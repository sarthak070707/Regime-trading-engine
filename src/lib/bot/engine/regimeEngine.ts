import type {
  Candle,
  Indicators,
  RegimeState,
  RegimeInfo,
  RegimeFilterResult,
  MarketSession,
} from '../types';

// ============================================================
// REGIME ENGINE — Master Market-Quality Controller
// ============================================================
// Pipeline: Indicators → Regime Engine → Signal → Trade
//
// This engine is AUTHORITATIVE. If regime fails, strategy NEVER runs.
// Not "reduced confidence" — complete rejection. Hard block.
//
// 6 Market Quality States (not direction):
//   TRENDING           — All filters pass, clear directional move
//   CHOPPY             — ADX too low, sideways garbage
//   LOW_VOLATILITY     — ATR too low, dead stock
//   OPENING_VOLATILITY — Before 9:30 IST, chaotic open
//   LUNCH_SESSION      — 12:00-13:30 IST, momentum dies
//   OVEREXTENDED       — Price too far from VWAP, chasing
//
// 5 Core Filters:
//   1. TIME_SESSION     — Hard block for off-hours
//   2. ADX_TREND        — Reject sideways garbage
//   3. ATR_EXPANSION    — Reject dead stocks
//   4. CANDLE_BODY      — Reject weak candles / fake breakouts
//   5. VWAP_DISTANCE    — Don't chase extended moves
//
// Plus: Opening Range Breakout (ORB) logic after 9:30 IST
// Quality Score: 0-100 with deductions per failed filter
// ============================================================

// ============================================================
// IST TIME HELPERS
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

// ============================================================
// MARKET SESSION
// ============================================================

export function getMarketSession(): MarketSession {
  const totalMin = getISTTotalMinutes();

  if (totalMin < 9 * 60 + 15) return 'PRE_MARKET';
  if (totalMin < 9 * 60 + 30) return 'OPENING_RANGE';
  if (totalMin < 12 * 60) return 'MORNING';
  if (totalMin < 13 * 60 + 30) return 'LUNCH';
  if (totalMin < 14 * 60 + 45) return 'AFTERNOON';
  if (totalMin < 15 * 60 + 15) return 'CLOSING';
  return 'CLOSED';
}

/** Quick check: is the current session allowed for trading? */
export function isSessionTradable(): boolean {
  const session = getMarketSession();
  return ['MORNING', 'AFTERNOON', 'CLOSING'].includes(session);
}

/** Get current IST time string for display */
export function getISTTimeString(): string {
  const ist = getISTDate();
  return ist.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

// ============================================================
// THRESHOLDS
// ============================================================

const ADX_MINIMUM = 20;
const ATR_MIN_PERCENT = 0.3;
const BODY_MIN_RATIO = 0.4;
const VWAP_MAX_DISTANCE_PERCENT = 1.5;
const QUALITY_SCORE_THRESHOLD = 70;

// Quality score deductions
const DEDUCTION_ADX_FAIL = 30;
const DEDUCTION_ATR_FAIL = 25;
const DEDUCTION_CANDLE_FAIL = 20;
const DEDUCTION_VWAP_FAIL = 25;
const DEDUCTION_SESSION_FAIL = 50;
const DEDUCTION_ORB_INSIDE = 15;

// ============================================================
// FILTER 1 — TIME_SESSION
// ============================================================
// Market open is chaotic garbage. The first 15 minutes (9:15-9:30)
// are for building the opening range, NOT for trading.
// Lunch session (12:00-13:30) — momentum dies.
// Hard block — if session doesn't allow, skip all other filters.
// ============================================================

function filterTimeSession(session: MarketSession): RegimeFilterResult {
  const noTradeSessions: MarketSession[] = [
    'PRE_MARKET',
    'OPENING_RANGE',
    'LUNCH',
    'CLOSED',
  ];

  if (noTradeSessions.includes(session)) {
    const sessionLabels: Record<string, string> = {
      PRE_MARKET: 'Market not open yet (before 9:15 IST)',
      OPENING_RANGE: 'Building opening range (9:15-9:30 IST) — wait for breakout',
      LUNCH: 'Lunch session (12:00-13:30 IST) — momentum dies',
      CLOSED: 'Market closed (after 15:15 IST)',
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
// FILTER 2 — ADX_TREND
// ============================================================
// ADX < 20 = sideways garbage, no directional conviction
// ADX >= 20 = trending, worth trading
// ADX >= 30 = strong trend, best conditions
// ============================================================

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

  const strengthLabel = adx >= 30 ? 'STRONG trend' : 'trend confirmed';
  return {
    passed: true,
    reason: `ADX ${adx.toFixed(1)} >= ${ADX_MINIMUM} — ${strengthLabel}`,
    filter: 'ADX_TREND',
    value: adx,
    threshold: ADX_MINIMUM,
  };
}

// ============================================================
// FILTER 3 — ATR_EXPANSION
// ============================================================
// ATR tells us how much a stock moves per candle.
// If ATR is too low relative to price, the stock is dead —
// no point trading it (commissions will eat profits).
// Check: ATR / Price >= 0.3% minimum threshold
// ============================================================

function filterATRExpansion(
  indicators: Indicators,
  price: number
): RegimeFilterResult {
  if (price <= 0) {
    return {
      passed: false,
      reason: 'Invalid price — cannot calculate ATR expansion',
      filter: 'ATR_EXPANSION',
      value: 0,
      threshold: ATR_MIN_PERCENT,
    };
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
// FILTER 4 — CANDLE_BODY
// ============================================================
// A strong candle has a body that's at least 40% of the total range.
// Weak candles (doji, spinning tops) = indecision = fake breakouts.
// Check last 3 candles — at least 2 must have body >= 40% of range.
// ============================================================

function filterCandleBodyStrength(candles: Candle[]): RegimeFilterResult {
  if (candles.length < 3) {
    return {
      passed: false,
      reason: `Not enough candles (${candles.length}/3) — cannot evaluate body strength`,
      filter: 'CANDLE_BODY',
      value: 0,
      threshold: BODY_MIN_RATIO,
    };
  }

  const last3 = candles.slice(-3);
  let strongCandles = 0;
  const bodyRatios: number[] = [];

  for (const c of last3) {
    const range = c.high - c.low;
    const body = Math.abs(c.close - c.open);
    const bodyRatio = range > 0 ? body / range : 0;
    bodyRatios.push(bodyRatio);

    if (bodyRatio >= BODY_MIN_RATIO) {
      strongCandles++;
    }
  }

  const avgBodyRatio =
    bodyRatios.reduce((sum, r) => sum + r, 0) / bodyRatios.length;

  if (strongCandles < 2) {
    return {
      passed: false,
      reason: `Only ${strongCandles}/3 strong candles (avg body ${(avgBodyRatio * 100).toFixed(0)}%) — indecision / fake breakout`,
      filter: 'CANDLE_BODY',
      value: avgBodyRatio,
      threshold: BODY_MIN_RATIO,
    };
  }

  return {
    passed: true,
    reason: `${strongCandles}/3 strong candles (avg body ${(avgBodyRatio * 100).toFixed(0)}%) — conviction present`,
    filter: 'CANDLE_BODY',
    value: avgBodyRatio,
    threshold: BODY_MIN_RATIO,
  };
}

// ============================================================
// FILTER 5 — VWAP_DISTANCE
// ============================================================
// VWAP is the institutional benchmark price.
// If price is too far above VWAP (for BUY) or below VWAP (for SELL),
// you're chasing — the move is extended and likely to revert.
// Max distance from VWAP: +/-1.5%
// ============================================================

function filterVWAPDistance(
  price: number,
  indicators: Indicators,
  intendedDirection: 'BUY' | 'SELL'
): RegimeFilterResult {
  const vwap = indicators.vwap;

  if (vwap <= 0) {
    // VWAP not available yet (start of day), allow trading
    return {
      passed: true,
      reason: 'VWAP not available yet — allowing trade',
      filter: 'VWAP_DISTANCE',
      value: 0,
      threshold: VWAP_MAX_DISTANCE_PERCENT,
    };
  }

  const distancePercent = ((price - vwap) / vwap) * 100;

  if (intendedDirection === 'BUY' && distancePercent > VWAP_MAX_DISTANCE_PERCENT) {
    return {
      passed: false,
      reason: `Price ${distancePercent.toFixed(1)}% above VWAP \u20B9${vwap.toFixed(2)} — chasing! Wait for pullback.`,
      filter: 'VWAP_DISTANCE',
      value: distancePercent,
      threshold: VWAP_MAX_DISTANCE_PERCENT,
    };
  }

  if (
    intendedDirection === 'SELL' &&
    distancePercent < -VWAP_MAX_DISTANCE_PERCENT
  ) {
    return {
      passed: false,
      reason: `Price ${Math.abs(distancePercent).toFixed(1)}% below VWAP \u20B9${vwap.toFixed(2)} — oversold chase! Wait for bounce.`,
      filter: 'VWAP_DISTANCE',
      value: Math.abs(distancePercent),
      threshold: VWAP_MAX_DISTANCE_PERCENT,
    };
  }

  return {
    passed: true,
    reason: `Price within ${VWAP_MAX_DISTANCE_PERCENT}% of VWAP \u20B9${vwap.toFixed(2)} (${distancePercent >= 0 ? '+' : ''}${distancePercent.toFixed(1)}%)`,
    filter: 'VWAP_DISTANCE',
    value: Math.abs(distancePercent),
    threshold: VWAP_MAX_DISTANCE_PERCENT,
  };
}

// ============================================================
// OPENING RANGE BREAKOUT (ORB)
// ============================================================
// After 9:30 IST:
//   - Use the 9:15-9:30 range as "opening range"
//   - BUY only if price > openingRangeHigh
//   - SELL only if price < openingRangeLow
//   - Otherwise: inside range (wait for breakout)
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
 * Returns null if no candles provided. Returns non-ready if no
 * 9:15-9:30 candles found yet.
 */
export function calculateOpeningRange(candles: Candle[]): OpeningRange | null {
  if (candles.length === 0) return null;

  const ist = getISTDate();
  const todayStr = ist.toISOString().slice(0, 10); // YYYY-MM-DD

  // Filter candles from today only, between 9:15 and 9:30 IST
  const openingCandles = candles.filter((c) => {
    const candleDate = new Date(c.timestamp);
    const candleIST = new Date(
      c.timestamp +
        5.5 * 60 * 60 * 1000 +
        candleDate.getTimezoneOffset() * 60 * 1000
    );
    const candleDateStr = candleIST.toISOString().slice(0, 10);
    const candleTotalMin = candleIST.getHours() * 60 + candleIST.getMinutes();

    // Must be today and between 9:15 and 9:30 IST
    return (
      candleDateStr === todayStr &&
      candleTotalMin >= 9 * 60 + 15 &&
      candleTotalMin < 9 * 60 + 30
    );
  });

  if (openingCandles.length === 0) {
    return { high: 0, low: 0, range: 0, ready: false };
  }

  const high = Math.max(...openingCandles.map((c) => c.high));
  const low = Math.min(...openingCandles.map((c) => c.low));

  return {
    high,
    low,
    range: high - low,
    ready: true,
  };
}

/**
 * Check if price breaks above/below the opening range.
 * After 9:30 IST, only trade in the direction of the breakout.
 * Inside range → no trade in either direction.
 */
function checkOpeningRangeBreakout(
  price: number,
  openingRange: OpeningRange | null,
  session: MarketSession
): { canBuy: boolean; canSell: boolean; isInside: boolean; reason: string } {
  // ORB only applies after the opening range is built (MORNING session onwards)
  if (
    session === 'PRE_MARKET' ||
    session === 'OPENING_RANGE' ||
    session === 'CLOSED'
  ) {
    return {
      canBuy: true,
      canSell: true,
      isInside: false,
      reason: 'Outside ORB window — no breakout check',
    };
  }

  if (!openingRange || !openingRange.ready) {
    // No opening range data — allow trading but flag it
    return {
      canBuy: true,
      canSell: true,
      isInside: false,
      reason: 'Opening range not available — ORB check skipped',
    };
  }

  const canBuy = price > openingRange.high;
  const canSell = price < openingRange.low;

  if (!canBuy && !canSell) {
    return {
      canBuy: false,
      canSell: false,
      isInside: true,
      reason: `Price \u20B9${price.toFixed(2)} inside opening range [\u20B9${openingRange.low.toFixed(2)} - \u20B9${openingRange.high.toFixed(2)}] — wait for breakout`,
    };
  }

  if (canBuy) {
    return {
      canBuy: true,
      canSell: false,
      isInside: false,
      reason: `Price above ORB high \u20B9${openingRange.high.toFixed(2)} — bullish breakout confirmed`,
    };
  }

  return {
    canBuy: false,
    canSell: true,
    isInside: false,
    reason: `Price below ORB low \u20B9${openingRange.low.toFixed(2)} — bearish breakout confirmed`,
  };
}

// ============================================================
// QUALITY SCORE CALCULATION
// ============================================================
// Start at 100, deduct per failed filter:
//   - Session blocked:     -50
//   - ADX < 20:            -30
//   - ATR too low:         -25
//   - Weak candle body:    -20
//   - VWAP overextended:   -25
//   - Inside ORB:          -15
//
// Score >= 70 → canTrade eligible (subject to individual filter results)
// Score < 70  → canTrade = false (hard block)
// ============================================================

function calculateQualityScore(
  filters: RegimeFilterResult[],
  orbInside: boolean
): number {
  let score = 100;

  for (const f of filters) {
    if (f.passed) continue;

    switch (f.filter) {
      case 'TIME_SESSION':
        score -= DEDUCTION_SESSION_FAIL;
        break;
      case 'ADX_TREND':
        score -= DEDUCTION_ADX_FAIL;
        break;
      case 'ATR_EXPANSION':
        score -= DEDUCTION_ATR_FAIL;
        break;
      case 'CANDLE_BODY':
        score -= DEDUCTION_CANDLE_FAIL;
        break;
      case 'VWAP_DISTANCE':
        score -= DEDUCTION_VWAP_FAIL;
        break;
    }
  }

  // ORB inside range deduction (not a filter failure, but reduces quality)
  if (orbInside) {
    score -= DEDUCTION_ORB_INSIDE;
  }

  return Math.max(0, Math.min(100, score));
}

// ============================================================
// REGIME DETERMINATION
// ============================================================
// Priority order for regime assignment:
//   1. Session block → OPENING_VOLATILITY or LUNCH_SESSION
//   2. ADX < 20 → CHOPPY
//   3. ATR too low → LOW_VOLATILITY
//   4. Candle body weak → CHOPPY
//   5. VWAP overextended → OVEREXTENDED
//   6. All pass → TRENDING
// ============================================================

function determineRegimeFromFilters(
  session: MarketSession,
  filters: RegimeFilterResult[]
): RegimeState {
  // Priority 1: Session blocks
  const sessionFilter = filters.find((f) => f.filter === 'TIME_SESSION');
  if (sessionFilter && !sessionFilter.passed) {
    if (session === 'LUNCH') return 'LUNCH_SESSION';
    return 'OPENING_VOLATILITY';
  }

  // Priority 2: ADX too low → CHOPPY
  const adxFilter = filters.find((f) => f.filter === 'ADX_TREND');
  if (adxFilter && !adxFilter.passed) {
    return 'CHOPPY';
  }

  // Priority 3: ATR too low → LOW_VOLATILITY
  const atrFilter = filters.find((f) => f.filter === 'ATR_EXPANSION');
  if (atrFilter && !atrFilter.passed) {
    return 'LOW_VOLATILITY';
  }

  // Priority 4: Candle body weak → CHOPPY (indecision)
  const candleFilter = filters.find((f) => f.filter === 'CANDLE_BODY');
  if (candleFilter && !candleFilter.passed) {
    return 'CHOPPY';
  }

  // Priority 5: VWAP overextended → OVEREXTENDED
  const vwapFilter = filters.find((f) => f.filter === 'VWAP_DISTANCE');
  if (vwapFilter && !vwapFilter.passed) {
    return 'OVEREXTENDED';
  }

  // All filters passed
  return 'TRENDING';
}

// ============================================================
// MASTER REGIME ENGINE — evaluateRegime()
// ============================================================
// Combines all 5 filters + ORB + session into a single regime.
// This is the AUTHORITATIVE gatekeeper:
//   1. Can we trade at all? (session, time) — HARD BLOCK
//   2. Is there a trend? (ADX, ATR)
//   3. Is the move real? (candle body)
//   4. Are we chasing? (VWAP)
//   5. Did we break out? (ORB)
//   6. Is the quality score sufficient? (>= 70)
//
// If regime fails, strategy NEVER runs. Complete rejection.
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

  // ────────────────────────────────────────────────────────
  // FILTER 1: TIME_SESSION — absolute gate
  // If session doesn't allow trading, skip all other filters.
  // Hard block — nothing else matters if we can't trade.
  // ────────────────────────────────────────────────────────
  const sessionFilter = filterTimeSession(session);
  filters.push(sessionFilter);

  if (!sessionFilter.passed) {
    const regime: RegimeState =
      session === 'LUNCH' ? 'LUNCH_SESSION' : 'OPENING_VOLATILITY';
    const qualityScore = calculateQualityScore(filters, false);

    return {
      regime,
      canTrade: false,
      filters,
      openingRange,
      session,
      qualityScore,
      summary: `\u26D4 SESSION BLOCKED: ${sessionFilter.reason}`,
      blockingFilter: 'TIME_SESSION',
    };
  }

  // ────────────────────────────────────────────────────────
  // FILTERS 2-5: Run all remaining filters
  // ────────────────────────────────────────────────────────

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

  // ────────────────────────────────────────────────────────
  // ORB CHECK — Opening Range Breakout
  // After 9:30 IST, only trade in the direction of the breakout.
  // Inside range → blocks both directions.
  // ────────────────────────────────────────────────────────
  const orb = checkOpeningRangeBreakout(price, openingRange, session);
  const orbBlocksDirection =
    (intendedDirection === 'BUY' && !orb.canBuy) ||
    (intendedDirection === 'SELL' && !orb.canSell);

  // ────────────────────────────────────────────────────────
  // QUALITY SCORE CALCULATION
  // ────────────────────────────────────────────────────────
  const qualityScore = calculateQualityScore(filters, orb.isInside);

  // ────────────────────────────────────────────────────────
  // DETERMINE REGIME STATE
  // ────────────────────────────────────────────────────────
  const allFiltersPassed = filters.every((f) => f.passed);

  let regime: RegimeState;
  let canTrade: boolean;
  let summary: string;
  let blockingFilter: string | null;

  if (!allFiltersPassed) {
    // At least one filter failed — determine which regime
    regime = determineRegimeFromFilters(session, filters);
    canTrade = false;

    // Find the first failed filter as the blocking filter
    const failed = filters.find((f) => !f.passed);
    blockingFilter = failed ? failed.filter : null;

    const failedNames = filters
      .filter((f) => !f.passed)
      .map((f) => f.filter)
      .join(', ');
    summary = `\u26D4 ${failedNames} blocked — ${failed?.reason}`;
  } else if (orbBlocksDirection) {
    // All 5 filters passed, but ORB blocks this specific direction
    regime = 'CHOPPY'; // Inside ORB range = no clear direction yet
    canTrade = false;
    blockingFilter = 'ORB';

    if (orb.isInside) {
      summary = `\u26D4 ORB: Price inside opening range — wait for breakout. ${orb.reason}`;
    } else {
      summary = `\u26D4 ORB: ${orb.reason}`;
    }
  } else if (qualityScore < QUALITY_SCORE_THRESHOLD) {
    // All individual filters passed, but quality score too low
    // This can happen if ORB inside range brings score below threshold
    regime = 'CHOPPY'; // Insufficient quality overall
    canTrade = false;
    blockingFilter = 'QUALITY_SCORE';

    summary = `\u26D4 Quality score ${qualityScore} < ${QUALITY_SCORE_THRESHOLD} — insufficient market quality. ${
      orb.isInside ? 'Inside ORB range.' : ''
    }`;
  } else {
    // ALL CLEAR — TRENDING regime, trade allowed
    regime = 'TRENDING';
    canTrade = true;
    blockingFilter = null;

    const direction = intendedDirection === 'BUY' ? 'UP' : 'DOWN';
    const orbNote = orb.isInside
      ? ''
      : openingRange?.ready
        ? ` + ORB breakout ${intendedDirection === 'BUY' ? 'above' : 'below'} \u20B9${intendedDirection === 'BUY' ? openingRange.high.toFixed(2) : openingRange.low.toFixed(2)}`
        : '';

    summary = `\u2705 TRENDING ${direction} — all 5 filters passed (score: ${qualityScore})${orbNote}`;
  }

  return {
    regime,
    canTrade,
    filters,
    openingRange,
    session,
    qualityScore,
    summary,
    blockingFilter,
  };
}
