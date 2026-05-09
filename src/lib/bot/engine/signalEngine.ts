// ============================================================
// SIGNAL ENGINE — Intraday Trading Bot
// ============================================================
// Pipeline: Indicators → Regime Check → Signal Direction → Levels
//
// Design Philosophy:
//   - Signal Engine generates signals. It does NOT decide to trade.
//   - Regime Engine decides IF we can trade. Signal Engine decides WHICH direction.
//   - If regime blocks: always output NEUTRAL with explanation.
//   - No forced BUY/SELL when market is unclear.
//
// Condition Thresholds:
//   - 3/6 conditions → show signal (for visibility)
//   - 4/6 conditions → strong enough for trade execution (shouldOpenTrade = true)
//   - Must have at least 3 CORE conditions (non-volume) for trade
// ============================================================

import type {
  Candle,
  Indicators,
  Signal,
  SignalType,
  SignalStrength,
  ScanResult,
  ExitSignal,
  ExitReason,
  Trade,
  RegimeInfo,
} from '../types';

import { isSessionTradable, getMarketSession } from './regimeEngine';

// ============================================================
// THRESHOLDS & CONSTANTS
// ============================================================

/** Minimum conditions to show a signal (for visibility) — 3/6 is enough to indicate a direction */
const MIN_CONDITIONS_FOR_SIGNAL = 3;

/** Minimum conditions to OPEN A TRADE (stricter) — 4/6 ensures quality */
const MIN_CONDITIONS_FOR_TRADE = 4;

/** Minimum CORE conditions (non-volume) for trade execution */
const MIN_CORE_CONDITIONS_FOR_TRADE = 3;

/** ADX threshold for signal display (wider, more permissive) */
const ADX_THRESHOLD_SIGNAL = 12;

/** ADX threshold for trade execution (stricter) */
const ADX_THRESHOLD_TRADE = 20;

/** RSI threshold for BUY signal display (wider) */
const RSI_BUY_SIGNAL = 45;

/** RSI threshold for BUY trade execution (tighter) */
const RSI_BUY_TRADE = 48;

/** RSI threshold for SELL signal display (wider) */
const RSI_SELL_SIGNAL = 55;

/** RSI threshold for SELL trade execution (tighter) */
const RSI_SELL_TRADE = 52;

/** ATR multiplier for stop-loss calculation */
const ATR_SL_MULTIPLIER = 1.5;

// ============================================================
// CONDITION CHECKS — BUY & SELL
// ============================================================

/**
 * Check 6 BUY conditions:
 *   1. Price > EMA9
 *   2. EMA9 > EMA20
 *   3. RSI > threshold (48 for trade, 45 for signal display)
 *   4. ADX > threshold (20 for trade, 12 for signal display)
 *   5. +DI > -DI
 *   6. Volume spike (confirmation)
 *
 * Returns detailed results including which conditions passed/failed.
 */
export function checkBuyConditions(
  price: number,
  indicators: Indicators,
  mode: 'signal' | 'trade' = 'signal'
): {
  passed: boolean;
  reasons: string[];
  failedReasons: string[];
  conditionsMet: number;
  coreConditionsMet: number;
} {
  const reasons: string[] = [];
  const failedReasons: string[] = [];

  const rsiThreshold = mode === 'trade' ? RSI_BUY_TRADE : RSI_BUY_SIGNAL;
  const adxThreshold = mode === 'trade' ? ADX_THRESHOLD_TRADE : ADX_THRESHOLD_SIGNAL;
  const minConditions = mode === 'trade' ? MIN_CONDITIONS_FOR_TRADE : MIN_CONDITIONS_FOR_SIGNAL;
  const minCore = mode === 'trade' ? MIN_CORE_CONDITIONS_FOR_TRADE : 2;

  // Condition 1: Price > EMA9
  if (price > indicators.ema9) {
    reasons.push('Price > EMA9 ✓');
  } else {
    failedReasons.push('Price below EMA9');
  }

  // Condition 2: EMA9 > EMA20
  if (indicators.ema9 > indicators.ema20) {
    reasons.push('EMA9 > EMA20 ✓');
  } else {
    failedReasons.push('EMA9 below EMA20');
  }

  // Condition 3: RSI > threshold
  if (indicators.rsi > rsiThreshold) {
    reasons.push(`RSI ${indicators.rsi.toFixed(1)} > ${rsiThreshold} ✓`);
  } else {
    failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} <= ${rsiThreshold}`);
  }

  // Condition 4: ADX > threshold
  if (indicators.adx > adxThreshold) {
    reasons.push(`ADX ${indicators.adx.toFixed(1)} > ${adxThreshold} ✓`);
  } else {
    failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= ${adxThreshold}`);
  }

  // Condition 5: +DI > -DI
  if (indicators.plusDI > indicators.minusDI) {
    reasons.push('+DI > -DI ✓');
  } else {
    failedReasons.push('+DI <= -DI');
  }

  // Condition 6: Volume spike (confirmation)
  if (indicators.volumeSpike) {
    reasons.push('Volume spike ✓');
  } else {
    failedReasons.push('No volume spike');
  }

  const conditionsMet = reasons.length;
  const coreConditionsMet = reasons.filter(
    (r) =>
      r.includes('EMA9') ||
      r.includes('RSI') ||
      r.includes('ADX') ||
      r.includes('DI') ||
      r.includes('Price')
  ).length;

  return {
    passed: conditionsMet >= minConditions && coreConditionsMet >= minCore,
    reasons,
    failedReasons,
    conditionsMet,
    coreConditionsMet,
  };
}

/**
 * Check 6 SELL conditions:
 *   1. Price < EMA9
 *   2. EMA9 < EMA20
 *   3. RSI < threshold (52 for trade, 55 for signal display)
 *   4. ADX > threshold (20 for trade, 12 for signal display)
 *   5. -DI > +DI
 *   6. Volume spike (confirmation)
 *
 * Returns detailed results including which conditions passed/failed.
 */
export function checkSellConditions(
  price: number,
  indicators: Indicators,
  mode: 'signal' | 'trade' = 'signal'
): {
  passed: boolean;
  reasons: string[];
  failedReasons: string[];
  conditionsMet: number;
  coreConditionsMet: number;
} {
  const reasons: string[] = [];
  const failedReasons: string[] = [];

  const rsiThreshold = mode === 'trade' ? RSI_SELL_TRADE : RSI_SELL_SIGNAL;
  const adxThreshold = mode === 'trade' ? ADX_THRESHOLD_TRADE : ADX_THRESHOLD_SIGNAL;
  const minConditions = mode === 'trade' ? MIN_CONDITIONS_FOR_TRADE : MIN_CONDITIONS_FOR_SIGNAL;
  const minCore = mode === 'trade' ? MIN_CORE_CONDITIONS_FOR_TRADE : 2;

  // Condition 1: Price < EMA9
  if (price < indicators.ema9) {
    reasons.push('Price < EMA9 ✓');
  } else {
    failedReasons.push('Price above EMA9');
  }

  // Condition 2: EMA9 < EMA20
  if (indicators.ema9 < indicators.ema20) {
    reasons.push('EMA9 < EMA20 ✓');
  } else {
    failedReasons.push('EMA9 above EMA20');
  }

  // Condition 3: RSI < threshold
  if (indicators.rsi < rsiThreshold) {
    reasons.push(`RSI ${indicators.rsi.toFixed(1)} < ${rsiThreshold} ✓`);
  } else {
    failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} >= ${rsiThreshold}`);
  }

  // Condition 4: ADX > threshold
  if (indicators.adx > adxThreshold) {
    reasons.push(`ADX ${indicators.adx.toFixed(1)} > ${adxThreshold} ✓`);
  } else {
    failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= ${adxThreshold}`);
  }

  // Condition 5: -DI > +DI
  if (indicators.minusDI > indicators.plusDI) {
    reasons.push('-DI > +DI ✓');
  } else {
    failedReasons.push('-DI <= +DI');
  }

  // Condition 6: Volume spike (confirmation)
  if (indicators.volumeSpike) {
    reasons.push('Volume spike ✓');
  } else {
    failedReasons.push('No volume spike');
  }

  const conditionsMet = reasons.length;
  const coreConditionsMet = reasons.filter(
    (r) =>
      r.includes('EMA9') ||
      r.includes('RSI') ||
      r.includes('ADX') ||
      r.includes('DI') ||
      r.includes('Price')
  ).length;

  return {
    passed: conditionsMet >= minConditions && coreConditionsMet >= minCore,
    reasons,
    failedReasons,
    conditionsMet,
    coreConditionsMet,
  };
}

// ============================================================
// SIGNAL STRENGTH CALCULATION
// ============================================================

/**
 * Calculate signal strength based on conditions met and RSI range.
 *
 * STRONG:   6/6 conditions + RSI in sweet spot (BUY: 55-75, SELL: 25-45)
 * MODERATE: 5/6 conditions
 * WEAK:     3-4/6 conditions
 */
function calculateSignalStrength(
  signalType: SignalType,
  conditionsMet: number,
  rsi: number
): SignalStrength {
  if (signalType === 'NEUTRAL') return 'WEAK';

  if (signalType === 'BUY') {
    if (conditionsMet === 6 && rsi >= 55 && rsi <= 75) return 'STRONG';
    if (conditionsMet >= 5) return 'MODERATE';
    return 'WEAK';
  } else {
    // SELL
    if (conditionsMet === 6 && rsi >= 25 && rsi <= 45) return 'STRONG';
    if (conditionsMet >= 5) return 'MODERATE';
    return 'WEAK';
  }
}

// ============================================================
// LEVEL CALCULATION — Entry / Stop-Loss / Target
// ============================================================

/**
 * Calculate stop-loss and target levels using ATR-based method.
 *
 * BUY:  SL = min(entry - 1.5*ATR, prevCandle.low), Target = entry + risk * targetRatio
 * SELL: SL = max(entry + 1.5*ATR, prevCandle.high), Target = entry - risk * targetRatio
 *
 * NEUTRAL: Returns entry price for both SL and target (no trade).
 */
function calculateLevels(
  signalType: SignalType,
  price: number,
  prevCandle: Candle | null,
  atr: number,
  targetRatio: number
): { stopLoss: number; target: number } {
  if (signalType === 'NEUTRAL') {
    return { stopLoss: price, target: price };
  }

  if (signalType === 'BUY') {
    const atrSL = price - ATR_SL_MULTIPLIER * atr;
    const candleSL = prevCandle ? prevCandle.low : price * 0.99;
    const stopLoss = Math.min(atrSL, candleSL);
    const risk = price - stopLoss;
    const target = price + risk * targetRatio;
    return {
      stopLoss: Math.round(stopLoss * 100) / 100,
      target: Math.round(target * 100) / 100,
    };
  } else {
    // SELL
    const atrSL = price + ATR_SL_MULTIPLIER * atr;
    const candleSL = prevCandle ? prevCandle.high : price * 1.01;
    const stopLoss = Math.max(atrSL, candleSL);
    const risk = stopLoss - price;
    const target = price - risk * targetRatio;
    return {
      stopLoss: Math.round(stopLoss * 100) / 100,
      target: Math.round(target * 100) / 100,
    };
  }
}

// ============================================================
// MAIN SIGNAL GENERATION
// ============================================================

/**
 * Generate a signal for a stock based on indicators, candles, and regime info.
 *
 * Pipeline:
 *   1. Check BUY conditions (6 conditions)
 *   2. Check SELL conditions (6 conditions)
 *   3. Determine intended direction from conditions
 *   4. Consult RegimeInfo — if regime blocks, output NEUTRAL
 *   5. Calculate entry/SL/target levels
 *   6. Calculate signal strength
 *
 * @param stock        Stock symbol
 * @param price        Current price
 * @param indicators   Calculated technical indicators
 * @param candles      Candle data (for level calculation)
 * @param regimeInfo   Regime evaluation (from RegimeEngine)
 * @param targetRatio  Risk:reward ratio for target calculation (default 2)
 * @param lastSignalType  Last signal type for this stock (for continuity)
 */
export function generateSignal(
  stock: string,
  price: number,
  indicators: Indicators,
  candles: Candle[],
  regimeInfo: RegimeInfo,
  targetRatio: number = 2,
  lastSignalType: SignalType | null = null
): ScanResult {
  const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : null;

  // ── Step 1: Check BUY conditions ──────────────────────────
  const buySignalResult = checkBuyConditions(price, indicators, 'signal');
  const buyTradeResult = checkBuyConditions(price, indicators, 'trade');

  // ── Step 2: Check SELL conditions ─────────────────────────
  const sellSignalResult = checkSellConditions(price, indicators, 'signal');
  const sellTradeResult = checkSellConditions(price, indicators, 'trade');

  const buyConditionsMet = buySignalResult.conditionsMet;
  const sellConditionsMet = sellSignalResult.conditionsMet;

  // ── Step 3: Determine intended direction ──────────────────
  // Which side has more conditions met? Minimum 3/6 required.
  let intendedDirection: 'BUY' | 'SELL' | null = null;
  let dominantConditionsMet = 0;

  if (
    buyConditionsMet >= MIN_CONDITIONS_FOR_SIGNAL &&
    buyConditionsMet >= sellConditionsMet
  ) {
    intendedDirection = 'BUY';
    dominantConditionsMet = buyConditionsMet;
  } else if (sellConditionsMet >= MIN_CONDITIONS_FOR_SIGNAL) {
    intendedDirection = 'SELL';
    dominantConditionsMet = sellConditionsMet;
  }

  // ── No direction at all — pure NEUTRAL ────────────────────
  if (!intendedDirection) {
    return {
      symbol: stock,
      signal: null,
      exitSignal: null,
      buyConditions: buySignalResult.reasons,
      sellConditions: sellSignalResult.reasons,
      reason: `Buy ${buyConditionsMet}/6 | Sell ${sellConditionsMet}/6 — NEUTRAL (no direction)`,
      regimeInfo,
    };
  }

  // ── Step 4: Consult RegimeInfo ────────────────────────────
  const isBuy = intendedDirection === 'BUY';
  const signalResult = isBuy ? buySignalResult : sellSignalResult;
  const tradeResult = isBuy ? buyTradeResult : sellTradeResult;

  let finalSignalType: SignalType;
  let shouldOpenTrade: boolean;

  if (regimeInfo.canTrade && regimeInfo.regime === 'TRENDING') {
    // Regime approves trading in this direction
    finalSignalType = intendedDirection;
    shouldOpenTrade = tradeResult.passed;
  } else {
    // Regime BLOCKS this direction — show NEUTRAL with explanation
    finalSignalType = 'NEUTRAL';
    shouldOpenTrade = false;
  }

  // ── Step 5: Calculate levels (SL/target) ─────────────────
  const { stopLoss, target } = calculateLevels(
    finalSignalType,
    price,
    prevCandle,
    indicators.atr,
    targetRatio
  );

  // ── Step 6: Calculate signal strength ─────────────────────
  const signalStrength = calculateSignalStrength(
    finalSignalType,
    dominantConditionsMet,
    indicators.rsi
  );

  // ── Build the Signal object ───────────────────────────────
  const signal: Signal = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    stock,
    signalType: finalSignalType,
    entryPrice: Math.round(price * 100) / 100,
    stopLoss,
    target,
    indicators,
    timeframe: '5m',
    timestamp: Date.now(),
    signalStrength,
    conditionsPassed: signalResult.reasons,
    conditionsFailed: signalResult.failedReasons,
    shouldOpenTrade,
    regimeInfo,
  };

  // ── Build reason string with regime info ──────────────────
  const regimeLabel = regimeInfo.canTrade
    ? `✅ ${regimeInfo.regime}`
    : `⛔ ${regimeInfo.regime}`;

  const tradeLabel = shouldOpenTrade
    ? '📊 TRADE'
    : finalSignalType === 'NEUTRAL'
      ? '🚫 BLOCKED'
      : '👁️ WATCH';

  const blockedReason = !regimeInfo.canTrade
    ? ` | Blocked: ${regimeInfo.blockingFilter || regimeInfo.filters.find((f) => !f.passed)?.filter || regimeInfo.summary}`
    : '';

  return {
    symbol: stock,
    signal,
    exitSignal: null,
    buyConditions: buySignalResult.reasons,
    sellConditions: sellSignalResult.reasons,
    reason: `${finalSignalType} [${signalStrength}] ${tradeLabel}: ${signalResult.reasons.join(', ')} (${dominantConditionsMet}/6) ${regimeLabel}${blockedReason}`,
    regimeInfo,
  };
}

// ============================================================
// OPPOSITE SIGNAL CHECK
// ============================================================

/**
 * Check if a new signal is opposite to an existing trade's direction.
 * Used to detect potential reversals that conflict with open positions.
 */
export function isOppositeSignal(
  tradeSignalType: 'BUY' | 'SELL',
  newSignalType: 'BUY' | 'SELL'
): boolean {
  return (
    (tradeSignalType === 'BUY' && newSignalType === 'SELL') ||
    (tradeSignalType === 'SELL' && newSignalType === 'BUY')
  );
}

// ============================================================
// EXIT CONDITIONS — 12 Conditions with Urgency Levels
// ============================================================
// Evaluates whether an active trade should be closed.
// Returns an ExitSignal with urgency level and reason, or null
// if the trade is healthy.
//
// Urgency Levels:
//   IMMEDIATE — Exit now, no questions asked
//   WARNING   — Consider exiting, trend may be turning
//   WATCH     — Monitor closely, no action needed yet
// ============================================================

export function checkExitConditions(
  trade: Trade,
  currentPrice: number,
  indicators: Indicators,
  candles: Candle[]
): ExitSignal | null {
  const isBuy = trade.signalType === 'BUY';
  const entryPrice = trade.entryPrice;
  const stopLoss = trade.stopLoss;
  const target = trade.target;
  const trailingStop = trade.trailingStop;

  // Calculate current P&L
  const pnl = isBuy
    ? (currentPrice - entryPrice) * trade.quantity
    : (entryPrice - currentPrice) * trade.quantity;

  const pnlPercent = isBuy
    ? ((currentPrice - entryPrice) / entryPrice) * 100
    : ((entryPrice - currentPrice) / entryPrice) * 100;

  const risk = Math.abs(entryPrice - stopLoss);
  const riskMultiple =
    risk > 0
      ? isBuy
        ? (currentPrice - entryPrice) / risk
        : (entryPrice - currentPrice) / risk
      : 0;

  // Collect all exit reasons with urgency
  const exitReasons: {
    reason: ExitReason;
    description: string;
    urgency: 'IMMEDIATE' | 'WARNING' | 'WATCH';
  }[] = [];

  // ── 1. STOP LOSS HIT — IMMEDIATE ─────────────────────────
  // Price has breached the stop loss level. No excuses, exit now.
  const slHit = isBuy ? currentPrice <= stopLoss : currentPrice >= stopLoss;
  if (slHit) {
    exitReasons.push({
      reason: 'STOP_LOSS_HIT',
      description: `Price ${isBuy ? 'dropped below' : 'rose above'} stop loss ₹${stopLoss.toFixed(2)}. Current: ₹${currentPrice.toFixed(2)}`,
      urgency: 'IMMEDIATE',
    });
  }

  // ── 2. TARGET HIT — IMMEDIATE ────────────────────────────
  // Price reached the target. Book profits.
  const tgtHit = isBuy ? currentPrice >= target : currentPrice <= target;
  if (tgtHit) {
    exitReasons.push({
      reason: 'TARGET_HIT',
      description: `Target ₹${target.toFixed(2)} reached! P&L: ₹${pnl.toFixed(2)} (${pnlPercent.toFixed(2)}%). Book profits now.`,
      urgency: 'IMMEDIATE',
    });
  }

  // ── 3. TRAILING STOP HIT — IMMEDIATE ─────────────────────
  // Price reversed from best level and hit the trailing stop.
  if (trailingStop) {
    const trailHit = isBuy
      ? currentPrice <= trailingStop
      : currentPrice >= trailingStop;
    if (trailHit) {
      exitReasons.push({
        reason: 'TRAILING_STOP',
        description: `Trailing stop ₹${trailingStop.toFixed(2)} hit. Price reversed from best level. Lock in ₹${pnl.toFixed(2)} profit.`,
        urgency: 'IMMEDIATE',
      });
    }
  }

  // ── 4. LUNCH SESSION EXIT — WARNING / IMMEDIATE ──────────
  // Close positions before lunch or don't hold through lunch.
  // If in profit, it's a warning. If in loss, exit immediately.
  if (!isSessionTradable()) {
    const session = getMarketSession();
    if (session === 'LUNCH') {
      exitReasons.push({
        reason: 'LUNCH_SESSION',
        description: `Lunch session (12:00-13:30 IST) — momentum dies. Consider closing position before lunch.`,
        urgency: pnl > 0 ? 'WARNING' : 'IMMEDIATE',
      });
    }
  }

  // ── 5. SIGNAL REVERSAL — WARNING / IMMEDIATE ─────────────
  // Opposite direction signal detected. Trend may be reversing.
  const oppositeResult = isBuy
    ? checkSellConditions(currentPrice, indicators, 'trade')
    : checkBuyConditions(currentPrice, indicators, 'trade');

  if (oppositeResult.passed) {
    exitReasons.push({
      reason: 'SIGNAL_REVERSAL',
      description: `Strong ${isBuy ? 'SELL' : 'BUY'} signal detected (${oppositeResult.conditionsMet}/6 conditions). Trend may be reversing. Consider exiting.`,
      urgency: oppositeResult.conditionsMet >= 5 ? 'IMMEDIATE' : 'WARNING',
    });
  }

  // ── 6. RSI OVERBOUGHT (BUY trade) — WARNING / IMMEDIATE ──
  if (isBuy && indicators.rsi > 75) {
    exitReasons.push({
      reason: 'RSI_OVERBOUGHT',
      description: `RSI at ${indicators.rsi.toFixed(1)} — overbought territory. Price may pull back. Consider booking partial profits.`,
      urgency: indicators.rsi > 80 ? 'IMMEDIATE' : 'WARNING',
    });
  }

  // ── 7. RSI OVERSOLD (SELL trade) — WARNING / IMMEDIATE ───
  if (!isBuy && indicators.rsi < 25) {
    exitReasons.push({
      reason: 'RSI_OVERSOLD',
      description: `RSI at ${indicators.rsi.toFixed(1)} — oversold territory. Short covering bounce likely. Consider exiting short.`,
      urgency: indicators.rsi < 20 ? 'IMMEDIATE' : 'WARNING',
    });
  }

  // ── 8. EMA CROSSOVER — WARNING / IMMEDIATE ───────────────
  // EMA9 has crossed EMA20 against our trade direction.
  // If price is also on the wrong side of EMA9 → IMMEDIATE.
  if (isBuy && indicators.ema9 < indicators.ema20) {
    exitReasons.push({
      reason: 'EMA_CROSSOVER',
      description: `EMA9 crossed below EMA20 — bearish crossover. The uptrend is weakening.`,
      urgency: currentPrice < indicators.ema9 ? 'IMMEDIATE' : 'WARNING',
    });
  }
  if (!isBuy && indicators.ema9 > indicators.ema20) {
    exitReasons.push({
      reason: 'EMA_CROSSOVER',
      description: `EMA9 crossed above EMA20 — bullish crossover. The downtrend is weakening.`,
      urgency: currentPrice > indicators.ema9 ? 'IMMEDIATE' : 'WARNING',
    });
  }

  // ── 9. ADX WEAKENING — WATCH / WARNING ───────────────────
  // ADX is fading, meaning the trend is losing momentum.
  // Only warn if we're in profit (riskMultiple > 0.5).
  if (indicators.adx < 15 && riskMultiple > 0.5) {
    exitReasons.push({
      reason: 'ADX_WEAKENING',
      description: `ADX at ${indicators.adx.toFixed(1)} — trend momentum fading. No strong directional bias. Consider exiting with ${pnlPercent.toFixed(1)}% profit.`,
      urgency: indicators.adx < 12 ? 'WARNING' : 'WATCH',
    });
  }

  // ── 10. VOLUME DRYING UP — WATCH ─────────────────────────
  // Volume is significantly below average. Move may be running
  // out of steam. Only warn if we have some profit.
  if (
    !indicators.volumeSpike &&
    indicators.currentVolume < indicators.avgVolume * 0.6 &&
    riskMultiple > 0.3
  ) {
    exitReasons.push({
      reason: 'VOLUME_DRYING',
      description: `Volume at ${(indicators.currentVolume / 1000000).toFixed(1)}M is ${((indicators.currentVolume / indicators.avgVolume) * 100).toFixed(0)}% of avg — participation declining. Move may be running out of steam.`,
      urgency: 'WATCH',
    });
  }

  // ── 11. TAKE PROFIT at 1:1 R:R — WATCH ──────────────────
  // At 1:1 risk:reward, suggest booking partial profits and
  // trailing the rest with SL at breakeven.
  if (riskMultiple >= 1.0 && riskMultiple < 1.5 && pnl > 0 && !tgtHit) {
    exitReasons.push({
      reason: 'TAKE_PROFIT_HALF',
      description: `At 1:1 R:R (₹${pnl.toFixed(2)} profit). You can book partial profits and trail the rest with SL at breakeven.`,
      urgency: 'WATCH',
    });
  }

  // ── 12. TIME-BASED EXIT — Square-off before market close ──
  // Warn 30 minutes before square-off, urgent at 15 minutes.
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(
    now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000
  );
  const istTotalMinutes = ist.getHours() * 60 + ist.getMinutes();
  const squareOffMinutes = 15 * 60 + 15; // 15:15 IST
  const minutesToSquareOff = squareOffMinutes - istTotalMinutes;

  if (minutesToSquareOff <= 30 && minutesToSquareOff > 0) {
    const isUrgent = minutesToSquareOff <= 15;
    exitReasons.push({
      reason: 'MARKET_CLOSE',
      description: `Market closes in ${minutesToSquareOff} min. Square off intraday positions before 15:15 IST to avoid auto-close.`,
      urgency: isUrgent ? 'IMMEDIATE' : 'WARNING',
    });
  }

  // ── 13. BREAKEVEN STOP suggestion — WATCH ────────────────
  // When in profit at 0.5-1.0 R:R, suggest moving SL to entry.
  if (pnl > 0 && riskMultiple >= 0.5 && riskMultiple < 1.0) {
    const currentSL = trailingStop || stopLoss;
    const slAtBreakeven = isBuy ? currentSL >= entryPrice : currentSL <= entryPrice;
    if (!slAtBreakeven) {
      exitReasons.push({
        reason: 'TAKE_PROFIT_HALF',
        description: `In profit (₹${pnl.toFixed(2)}, ${pnlPercent.toFixed(1)}%). Move your stop loss to breakeven ₹${entryPrice.toFixed(2)} to make this a risk-free trade.`,
        urgency: 'WATCH',
      });
    }
  }

  // ── No exit reasons — trade is healthy ────────────────────
  if (exitReasons.length === 0) return null;

  // ── Sort by urgency: IMMEDIATE > WARNING > WATCH ──────────
  const urgencyOrder: Record<string, number> = {
    IMMEDIATE: 0,
    WARNING: 1,
    WATCH: 2,
  };
  exitReasons.sort(
    (a, b) => urgencyOrder[a.urgency] - urgencyOrder[b.urgency]
  );

  const primary = exitReasons[0];
  const allDescriptions = exitReasons.map((e) => e.description).join(' | ');

  return {
    id: `exit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tradeId: trade.id,
    stock: trade.stock,
    tradeDirection: trade.signalType,
    signalType: 'EXIT',
    entryPrice,
    currentPrice,
    stopLoss,
    target,
    trailingStop,
    pnl: Math.round(pnl * 100) / 100,
    pnlPercent: Math.round(pnlPercent * 100) / 100,
    exitReason: primary.reason,
    exitDescription: allDescriptions,
    urgency: primary.urgency,
    timestamp: Date.now(),
    indicators,
  };
}
