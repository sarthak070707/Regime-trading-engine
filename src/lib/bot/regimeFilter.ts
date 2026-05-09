import type { Candle, Indicators, RegimeState, RegimeInfo, RegimeFilterResult, MarketSession } from './types';

// ============================================================
// REGIME FILTER SYSTEM
// ============================================================
// Pipeline: Indicators → Regime Filter → Signal → Trade
//
// 5 Core Filters:
//   1. Time Filter — No trade before 9:30 IST
//   2. ADX Trend Strength — Reject sideways garbage
//   3. ATR Expansion — Reject dead stocks with no movement
//   4. Candle Body Strength — Reject weak candles / fake breakouts
//   5. VWAP Distance — Don't chase extended moves
//
// Plus:
//   - Opening Range Breakout (ORB) logic after 9:30
//   - Market Session Filter (no trading 12:00-13:30 lunch)
//   - NEUTRAL regime when no clear edge exists
// ============================================================

// ============================================================
// IST Time Helpers
// ============================================================

function getISTDate(): Date {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  return new Date(now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000);
}

function getISTTotalMinutes(): number {
  const ist = getISTDate();
  return ist.getHours() * 60 + ist.getMinutes();
}

export function getMarketSession(): MarketSession {
  const totalMin = getISTTotalMinutes();

  if (totalMin < 9 * 60 + 15) return 'PRE_MARKET';
  if (totalMin < 9 * 60 + 30) return 'OPENING_RANGE';   // 9:15 - 9:30
  if (totalMin < 12 * 60)     return 'MORNING';          // 9:30 - 12:00
  if (totalMin < 13 * 60 + 30) return 'LUNCH';           // 12:00 - 13:30
  if (totalMin < 14 * 60 + 45) return 'AFTERNOON';       // 13:30 - 14:45
  if (totalMin < 15 * 60 + 15) return 'CLOSING';         // 14:45 - 15:15
  return 'CLOSED';
}

// ============================================================
// FILTER 1 — Time Filter: No Trade Before 9:30 IST
// ============================================================
// Market open is chaotic garbage. The first 15 minutes (9:15-9:30)
// are for building the opening range, NOT for trading.
// ============================================================

function filterTimeSession(session: MarketSession): RegimeFilterResult {
  // No trading during these sessions
  const noTradeSessions: MarketSession[] = ['PRE_MARKET', 'OPENING_RANGE', 'LUNCH', 'CLOSED'];
  if (noTradeSessions.includes(session)) {
    const sessionLabels: Record<string, string> = {
      PRE_MARKET: 'Market not open yet',
      OPENING_RANGE: 'Building opening range (9:15-9:30) — wait',
      LUNCH: 'Lunch session (12:00-13:30) — momentum dies',
      CLOSED: 'Market closed',
    };
    return {
      passed: false,
      reason: sessionLabels[session] || `Session: ${session}`,
      filter: 'TIME_SESSION',
      value: getISTTotalMinutes(),
      threshold: 9 * 60 + 30,
    };
  }

  return {
    passed: true,
    reason: `Session: ${session} — OK to trade`,
    filter: 'TIME_SESSION',
    value: getISTTotalMinutes(),
    threshold: 9 * 60 + 30,
  };
}

// ============================================================
// FILTER 2 — ADX Trend Strength Filter
// ============================================================
// ADX < 20 = sideways garbage, no directional conviction
// ADX >= 20 = trending, worth trading
// ADX >= 30 = strong trend, best conditions
// ============================================================

const ADX_MINIMUM = 20;

function filterADXTrend(indicators: Indicators): RegimeFilterResult {
  const adx = indicators.adx;

  if (adx < ADX_MINIMUM) {
    return {
      passed: false,
      reason: `ADX ${adx.toFixed(1)} < ${ADX_MINIMUM} — sideways/no trend. Wait for direction.`,
      filter: 'ADX_TREND',
      value: adx,
      threshold: ADX_MINIMUM,
    };
  }

  return {
    passed: true,
    reason: `ADX ${adx.toFixed(1)} >= ${ADX_MINIMUM} — trend confirmed`,
    filter: 'ADX_TREND',
    value: adx,
    threshold: ADX_MINIMUM,
  };
}

// ============================================================
// FILTER 3 — ATR Expansion Filter
// ============================================================
// ATR tells us how much a stock moves per candle.
// If ATR is too low relative to price, the stock is dead —
// no point trading it (commissions will eat profits).
//
// We check: ATR / Price > minimum threshold
// This gives us the "percentage daily range"
// ============================================================

const ATR_MIN_PERCENT = 0.3; // ATR must be at least 0.3% of price

function filterATRExpansion(indicators: Indicators, price: number): RegimeFilterResult {
  if (price <= 0) {
    return { passed: false, reason: 'Invalid price', filter: 'ATR_EXPANSION', value: 0, threshold: ATR_MIN_PERCENT };
  }

  const atrPercent = (indicators.atr / price) * 100;

  if (atrPercent < ATR_MIN_PERCENT) {
    return {
      passed: false,
      reason: `ATR ${atrPercent.toFixed(2)}% < ${ATR_MIN_PERCENT}% — stock barely moves. Dead money.`,
      filter: 'ATR_EXPANSION',
      value: atrPercent,
      threshold: ATR_MIN_PERCENT,
    };
  }

  return {
    passed: true,
    reason: `ATR ${atrPercent.toFixed(2)}% >= ${ATR_MIN_PERCENT}% — sufficient volatility`,
    filter: 'ATR_EXPANSION',
    value: atrPercent,
    threshold: ATR_MIN_PERCENT,
  };
}

// ============================================================
// FILTER 4 — Candle Body Strength
// ============================================================
// A strong candle has a body that's at least 50% of the total range.
// Weak candles (doji, spinning tops) = indecision = fake breakouts.
//
// Body = |Close - Open|
// Range = High - Low
// BodyRatio = Body / Range
// ============================================================

const BODY_MIN_RATIO = 0.4; // Body must be >= 40% of range

function filterCandleBodyStrength(candles: Candle[]): RegimeFilterResult {
  if (candles.length < 3) {
    return { passed: false, reason: 'Not enough candles', filter: 'CANDLE_BODY', value: 0, threshold: BODY_MIN_RATIO };
  }

  // Check last 3 candles — at least 2 should have decent body
  const last3 = candles.slice(-3);
  let strongCandles = 0;

  for (const c of last3) {
    const range = c.high - c.low;
    const body = Math.abs(c.close - c.open);
    const bodyRatio = range > 0 ? body / range : 0;

    if (bodyRatio >= BODY_MIN_RATIO) {
      strongCandles++;
    }
  }

  const avgBodyRatio = last3.reduce((sum, c) => {
    const range = c.high - c.low;
    const body = Math.abs(c.close - c.open);
    return sum + (range > 0 ? body / range : 0);
  }, 0) / last3.length;

  if (strongCandles < 2) {
    return {
      passed: false,
      reason: `Only ${strongCandles}/3 strong candles (avg body ${((avgBodyRatio) * 100).toFixed(0)}%). Indecision / fake breakout.`,
      filter: 'CANDLE_BODY',
      value: avgBodyRatio,
      threshold: BODY_MIN_RATIO,
    };
  }

  return {
    passed: true,
    reason: `${strongCandles}/3 strong candles (avg body ${((avgBodyRatio) * 100).toFixed(0)}%) — conviction present`,
    filter: 'CANDLE_BODY',
    value: avgBodyRatio,
    threshold: BODY_MIN_RATIO,
  };
}

// ============================================================
// FILTER 5 — VWAP Distance Filter
// ============================================================
// VWAP is the institutional benchmark price.
// If price is too far above VWAP (for BUY) or below VWAP (for SELL),
// you're chasing — the move is extended and likely to revert.
//
// Max distance from VWAP: ±1.5%
// ============================================================

const VWAP_MAX_DISTANCE_PERCENT = 1.5;

function filterVWAPDistance(
  price: number,
  indicators: Indicators,
  intendedDirection: 'BUY' | 'SELL'
): RegimeFilterResult {
  const vwap = indicators.vwap;
  if (vwap <= 0) {
    // VWAP not available yet (start of day), allow trading
    return { passed: true, reason: 'VWAP not available yet', filter: 'VWAP_DISTANCE', value: 0, threshold: VWAP_MAX_DISTANCE_PERCENT };
  }

  const distancePercent = ((price - vwap) / vwap) * 100;

  if (intendedDirection === 'BUY' && distancePercent > VWAP_MAX_DISTANCE_PERCENT) {
    return {
      passed: false,
      reason: `Price ${distancePercent.toFixed(1)}% above VWAP ₹${vwap.toFixed(2)} — chasing! Wait for pullback.`,
      filter: 'VWAP_DISTANCE',
      value: distancePercent,
      threshold: VWAP_MAX_DISTANCE_PERCENT,
    };
  }

  if (intendedDirection === 'SELL' && distancePercent < -VWAP_MAX_DISTANCE_PERCENT) {
    return {
      passed: false,
      reason: `Price ${Math.abs(distancePercent).toFixed(1)}% below VWAP ₹${vwap.toFixed(2)} — oversold! Wait for bounce.`,
      filter: 'VWAP_DISTANCE',
      value: Math.abs(distancePercent),
      threshold: VWAP_MAX_DISTANCE_PERCENT,
    };
  }

  return {
    passed: true,
    reason: `Price within ${VWAP_MAX_DISTANCE_PERCENT}% of VWAP ₹${vwap.toFixed(2)} (${distancePercent >= 0 ? '+' : ''}${distancePercent.toFixed(1)}%)`,
    filter: 'VWAP_DISTANCE',
    value: Math.abs(distancePercent),
    threshold: VWAP_MAX_DISTANCE_PERCENT,
  };
}

// ============================================================
// OPENING RANGE BREAKOUT (ORB) LOGIC
// ============================================================
// After 9:30 IST:
//   - Use the 9:15-9:30 range as "opening range"
//   - BUY only if price > openingRangeHigh
//   - SELL only if price < openingRangeLow
//   - Otherwise: NEUTRAL (price inside opening range)
//
// This filters fake morning moves and provides clear breakout levels.
// ============================================================

export interface OpeningRange {
  high: number;
  low: number;
  range: number;
  ready: boolean;
}

/**
 * Calculate opening range from today's 9:15-9:30 IST candles.
 * Returns null if we haven't reached 9:30 yet.
 */
export function calculateOpeningRange(candles: Candle[]): OpeningRange | null {
  if (candles.length === 0) return null;

  const ist = getISTDate();
  const todayStr = ist.toISOString().slice(0, 10); // YYYY-MM-DD

  // Filter candles from today only, between 9:15 and 9:30 IST
  // Candle timestamps are in ms, we need to check if they fall in the 9:15-9:30 IST window
  const openingCandles = candles.filter(c => {
    const candleDate = new Date(c.timestamp);
    const candleIST = new Date(c.timestamp + 5.5 * 60 * 60 * 1000 + candleDate.getTimezoneOffset() * 60 * 1000);
    const candleDateStr = candleIST.toISOString().slice(0, 10);
    const candleTotalMin = candleIST.getHours() * 60 + candleIST.getMinutes();

    // Must be today and between 9:15 and 9:30 IST
    return candleDateStr === todayStr && candleTotalMin >= 9 * 60 + 15 && candleTotalMin < 9 * 60 + 30;
  });

  if (openingCandles.length === 0) {
    // No opening range data yet
    return { high: 0, low: 0, range: 0, ready: false };
  }

  const high = Math.max(...openingCandles.map(c => c.high));
  const low = Math.min(...openingCandles.map(c => c.low));

  return {
    high,
    low,
    range: high - low,
    ready: true,
  };
}

/**
 * Check if price breaks above/below the opening range.
 * Returns NEUTRAL if price is inside the range.
 */
function checkOpeningRangeBreakout(
  price: number,
  openingRange: OpeningRange | null,
  session: MarketSession
): { canBuy: boolean; canSell: boolean; reason: string } {
  // ORB only applies after 9:30 (MORNING session onwards)
  if (session === 'PRE_MARKET' || session === 'OPENING_RANGE' || session === 'CLOSED') {
    return { canBuy: true, canSell: true, reason: 'Outside ORB window' };
  }

  if (!openingRange || !openingRange.ready) {
    // No opening range data — allow trading but flag it
    return { canBuy: true, canSell: true, reason: 'Opening range not available' };
  }

  const canBuy = price > openingRange.high;
  const canSell = price < openingRange.low;

  if (!canBuy && !canSell) {
    return {
      canBuy: false,
      canSell: false,
      reason: `Price ₹${price.toFixed(2)} inside opening range [₹${openingRange.low.toFixed(2)} - ₹${openingRange.high.toFixed(2)}] — wait for breakout`,
    };
  }

  if (canBuy) {
    return {
      canBuy: true,
      canSell: false,
      reason: `Price above ORB high ₹${openingRange.high.toFixed(2)} — bullish breakout`,
    };
  }

  return {
    canBuy: false,
    canSell: true,
    reason: `Price below ORB low ₹${openingRange.low.toFixed(2)} — bearish breakout`,
  };
}

// ============================================================
// MASTER REGIME FILTER
// ============================================================
// Combines all 5 filters + ORB + session into a single regime.
// This is the gatekeeper that decides:
//   1. Can we trade at all? (session, time)
//   2. Is there a trend? (ADX, ATR)
//   3. Is the move real? (candle body)
//   4. Are we chasing? (VWAP)
//   5. Did we break out? (ORB)
// ============================================================

export function evaluateRegime(
  indicators: Indicators,
  candles: Candle[],
  price: number,
  intendedDirection: 'BUY' | 'SELL',
  openingRange: OpeningRange | null
): RegimeInfo {
  const session = getMarketSession();
  const filters: RegimeFilterResult[] = [];

  // FILTER 1: Time/Session — absolute gate (can't trade at all if this fails)
  const sessionFilter = filterTimeSession(session);
  filters.push(sessionFilter);

  // If session doesn't allow trading, skip all other filters
  if (!sessionFilter.passed) {
    return {
      regime: 'NEUTRAL',
      canTrade: false,
      filters,
      openingRange,
      session,
      summary: `⛔ ${sessionFilter.reason}`,
    };
  }

  // FILTER 2: ADX Trend Strength
  const adxFilter = filterADXTrend(indicators);
  filters.push(adxFilter);

  // FILTER 3: ATR Expansion
  const atrFilter = filterATRExpansion(indicators, price);
  filters.push(atrFilter);

  // FILTER 4: Candle Body Strength
  const candleFilter = filterCandleBodyStrength(candles);
  filters.push(candleFilter);

  // FILTER 5: VWAP Distance (direction-dependent)
  const vwapFilter = filterVWAPDistance(price, indicators, intendedDirection);
  filters.push(vwapFilter);

  // Count how many filters passed
  const passedCount = filters.filter(f => f.passed).length;
  const totalFilters = filters.length;

  // ORB Check (not a blocking filter, but affects direction)
  const orb = checkOpeningRangeBreakout(price, openingRange, session);

  // Determine regime
  // All 5 filters must pass for TRENDING; otherwise NEUTRAL
  const allPassed = passedCount === totalFilters;

  // Direction check via ORB
  const orbBlocksDirection = !orb.canBuy && intendedDirection === 'BUY' || !orb.canSell && intendedDirection === 'SELL';

  let regime: RegimeState;
  let canTrade: boolean;
  let summary: string;

  if (!allPassed) {
    // Some filters failed — NEUTRAL regime, no trade
    regime = 'NEUTRAL';
    canTrade = false;
    const failedFilters = filters.filter(f => !f.passed).map(f => f.filter);
    summary = `⛔ ${failedFilters.join(', ')} blocked — ${filters.find(f => !f.passed)?.reason}`;
  } else if (orbBlocksDirection) {
    // All filters passed but ORB blocks this direction
    regime = 'NEUTRAL';
    canTrade = false;
    summary = `⛔ ORB: ${orb.reason}`;
  } else {
    // All clear — determine direction
    if (intendedDirection === 'BUY') {
      regime = 'TRENDING_UP';
      canTrade = true;
      summary = `✅ TRENDING UP — all ${totalFilters} filters passed + ORB breakout above ₹${openingRange?.high.toFixed(2) || '?'}`;
    } else {
      regime = 'TRENDING_DOWN';
      canTrade = true;
      summary = `✅ TRENDING DOWN — all ${totalFilters} filters passed + ORB breakout below ₹${openingRange?.low.toFixed(2) || '?'}`;
    }
  }

  return {
    regime,
    canTrade,
    filters,
    openingRange,
    session,
    summary,
  };
}

/**
 * Quick check: is the current session allowed for trading?
 * Used by the engine to block trades during lunch etc.
 */
export function isSessionTradable(): boolean {
  const session = getMarketSession();
  return ['MORNING', 'AFTERNOON', 'CLOSING'].includes(session);
}

/**
 * Get current IST time string for display
 */
export function getISTTimeString(): string {
  const ist = getISTDate();
  return ist.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
