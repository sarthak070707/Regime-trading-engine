import type { Indicators, Signal, SignalStrength, ScanResult, Candle } from './types';

// ============================================================
// Signal Generation Strategy
// ============================================================
// Design principle: ALWAYS show a signal for every stock.
// The signal represents the current directional bias.
// Trade execution is separate from signal display.
// ============================================================

// Minimum conditions to show a signal (for visibility) — 3/6 is enough to indicate a direction
const MIN_CONDITIONS_FOR_SIGNAL = 3;

// Minimum conditions to OPEN A TRADE (stricter) — 4/6 ensures quality
const MIN_CONDITIONS_FOR_TRADE = 4;

// Minimum CORE conditions (non-volume) for trade execution
const MIN_CORE_CONDITIONS_FOR_TRADE = 3;

// ADX threshold — 12 for signal display, 15 for trade execution
const ADX_THRESHOLD_SIGNAL = 12;
const ADX_THRESHOLD_TRADE = 15;

// RSI thresholds for signal display (wider)
const RSI_BUY_SIGNAL = 45;
const RSI_SELL_SIGNAL = 55;

// RSI thresholds for trade execution (tighter)
const RSI_BUY_TRADE = 48;
const RSI_SELL_TRADE = 52;

export function checkBuyConditions(
  price: number,
  indicators: Indicators,
  mode: 'signal' | 'trade' = 'signal'
): { passed: boolean; reasons: string[]; failedReasons: string[]; conditionsMet: number; coreConditionsMet: number } {
  const reasons: string[] = [];
  const failedReasons: string[] = [];

  const rsiThreshold = mode === 'trade' ? RSI_BUY_TRADE : RSI_BUY_SIGNAL;
  const adxThreshold = mode === 'trade' ? ADX_THRESHOLD_TRADE : ADX_THRESHOLD_SIGNAL;
  const minConditions = mode === 'trade' ? MIN_CONDITIONS_FOR_TRADE : MIN_CONDITIONS_FOR_SIGNAL;
  const minCore = mode === 'trade' ? MIN_CORE_CONDITIONS_FOR_TRADE : 2;

  // Core conditions
  if (price > indicators.ema9) { reasons.push('Price > EMA9 ✓'); } else { failedReasons.push('Price below EMA9'); }
  if (indicators.ema9 > indicators.ema20) { reasons.push('EMA9 > EMA20 ✓'); } else { failedReasons.push('EMA9 below EMA20'); }
  if (indicators.rsi > rsiThreshold) { reasons.push(`RSI ${indicators.rsi.toFixed(1)} > ${rsiThreshold} ✓`); } else { failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} <= ${rsiThreshold}`); }
  if (indicators.adx > adxThreshold) { reasons.push(`ADX ${indicators.adx.toFixed(1)} > ${adxThreshold} ✓`); } else { failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= ${adxThreshold}`); }
  if (indicators.plusDI > indicators.minusDI) { reasons.push('+DI > -DI ✓'); } else { failedReasons.push('+DI <= -DI'); }

  // Confirmation condition (nice to have)
  if (indicators.volumeSpike) { reasons.push('Volume spike ✓'); } else { failedReasons.push('No volume spike'); }

  const conditionsMet = reasons.length;
  const coreConditionsMet = reasons.filter(r =>
    r.includes('EMA9') || r.includes('RSI') || r.includes('ADX') || r.includes('DI') || r.includes('Price')
  ).length;

  return {
    passed: conditionsMet >= minConditions && coreConditionsMet >= minCore,
    reasons,
    failedReasons,
    conditionsMet,
    coreConditionsMet,
  };
}

export function checkSellConditions(
  price: number,
  indicators: Indicators,
  mode: 'signal' | 'trade' = 'signal'
): { passed: boolean; reasons: string[]; failedReasons: string[]; conditionsMet: number; coreConditionsMet: number } {
  const reasons: string[] = [];
  const failedReasons: string[] = [];

  const rsiThreshold = mode === 'trade' ? RSI_SELL_TRADE : RSI_SELL_SIGNAL;
  const adxThreshold = mode === 'trade' ? ADX_THRESHOLD_TRADE : ADX_THRESHOLD_SIGNAL;
  const minConditions = mode === 'trade' ? MIN_CONDITIONS_FOR_TRADE : MIN_CONDITIONS_FOR_SIGNAL;
  const minCore = mode === 'trade' ? MIN_CORE_CONDITIONS_FOR_TRADE : 2;

  // Core conditions
  if (price < indicators.ema9) { reasons.push('Price < EMA9 ✓'); } else { failedReasons.push('Price above EMA9'); }
  if (indicators.ema9 < indicators.ema20) { reasons.push('EMA9 < EMA20 ✓'); } else { failedReasons.push('EMA9 above EMA20'); }
  if (indicators.rsi < rsiThreshold) { reasons.push(`RSI ${indicators.rsi.toFixed(1)} < ${rsiThreshold} ✓`); } else { failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} >= ${rsiThreshold}`); }
  if (indicators.adx > adxThreshold) { reasons.push(`ADX ${indicators.adx.toFixed(1)} > ${adxThreshold} ✓`); } else { failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= ${adxThreshold}`); }
  if (indicators.minusDI > indicators.plusDI) { reasons.push('-DI > +DI ✓'); } else { failedReasons.push('-DI <= +DI'); }

  // Confirmation condition
  if (indicators.volumeSpike) { reasons.push('Volume spike ✓'); } else { failedReasons.push('No volume spike'); }

  const conditionsMet = reasons.length;
  const coreConditionsMet = reasons.filter(r =>
    r.includes('EMA9') || r.includes('RSI') || r.includes('ADX') || r.includes('DI') || r.includes('Price')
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
 * Calculate signal strength based on conditions met and RSI range.
 */
function calculateSignalStrength(
  signalType: 'BUY' | 'SELL',
  conditionsMet: number,
  rsi: number
): SignalStrength {
  if (signalType === 'BUY') {
    if (conditionsMet === 6 && rsi >= 55 && rsi <= 75) return 'STRONG';
    if (conditionsMet >= 5) return 'MODERATE';
    return 'WEAK';
  } else {
    if (conditionsMet === 6 && rsi >= 25 && rsi <= 45) return 'STRONG';
    if (conditionsMet >= 5) return 'MODERATE';
    return 'WEAK';
  }
}

function calculateLevels(
  signalType: 'BUY' | 'SELL',
  price: number,
  prevCandle: Candle | null,
  targetRatio: number = 2
): { stopLoss: number; target: number } {
  if (signalType === 'BUY') {
    const candleSL = prevCandle ? prevCandle.low : price * 0.99;
    const percentSL = price * 0.99;
    const stopLoss = Math.min(candleSL, percentSL);
    const risk = price - stopLoss;
    const target = price + (risk * targetRatio);
    return { stopLoss: Math.round(stopLoss * 100) / 100, target: Math.round(target * 100) / 100 };
  } else {
    const candleSL = prevCandle ? prevCandle.high : price * 1.01;
    const percentSL = price * 1.01;
    const stopLoss = Math.max(candleSL, percentSL);
    const risk = stopLoss - price;
    const target = price - (risk * targetRatio);
    return { stopLoss: Math.round(stopLoss * 100) / 100, target: Math.round(target * 100) / 100 };
  }
}

export function runStrategy(
  stock: string,
  price: number,
  indicators: Indicators,
  candles: Candle[],
  targetRatio: number = 2,
  lastSignalType: 'BUY' | 'SELL' | null = null
): { signal: Signal | null; reason: string } {
  const result = runDetailedStrategy(stock, price, indicators, candles, targetRatio, lastSignalType);
  return { signal: result.signal, reason: result.reason };
}

/**
 * Detailed strategy that ALWAYS generates a signal for visibility.
 * 
 * Key design:
 * - SIGNAL DISPLAY: If 3/6 conditions are met, show a signal (even if weak)
 * - TRADE EXECUTION: Only marked with shouldOpenTrade=true if 4/6+ conditions met
 * - NO COOLDOWN on signal display — cooldown is handled by the engine for trade execution only
 * - Each stock always shows its current directional bias
 */
export function runDetailedStrategy(
  stock: string,
  price: number,
  indicators: Indicators,
  candles: Candle[],
  targetRatio: number = 2,
  lastSignalType: 'BUY' | 'SELL' | null = null,
  lastSignalTimestamp: number = 0
): ScanResult {
  const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : null;

  // Check buy conditions in both modes
  const buySignalResult = checkBuyConditions(price, indicators, 'signal');
  const buyTradeResult = checkBuyConditions(price, indicators, 'trade');

  // Check sell conditions in both modes
  const sellSignalResult = checkSellConditions(price, indicators, 'signal');
  const sellTradeResult = checkSellConditions(price, indicators, 'trade');

  const buyConditionsMet = buySignalResult.conditionsMet;
  const sellConditionsMet = sellSignalResult.conditionsMet;

  // Determine the dominant direction
  // If BUY conditions >= SELL conditions, show BUY; otherwise SELL
  const dominantDirection = buyConditionsMet >= sellConditionsMet ? 'BUY' : 'SELL';
  const dominantConditionsMet = dominantDirection === 'BUY' ? buyConditionsMet : sellConditionsMet;

  // Only show a signal if at least MIN_CONDITIONS_FOR_SIGNAL conditions are met
  if (dominantConditionsMet < MIN_CONDITIONS_FOR_SIGNAL) {
    // Not enough conditions for even a weak signal
    return {
      symbol: stock,
      signal: null,
      buyConditions: buySignalResult.reasons,
      sellConditions: sellSignalResult.reasons,
      reason: `Buy ${buyConditionsMet}/6 | Sell ${sellConditionsMet}/6 — insufficient for signal`,
    };
  }

  // Generate the signal
  const isBuy = dominantDirection === 'BUY';
  const signalResult = isBuy ? buySignalResult : sellSignalResult;
  const tradeResult = isBuy ? buyTradeResult : sellTradeResult;
  const { stopLoss, target } = calculateLevels(dominantDirection, price, prevCandle, targetRatio);
  const signalStrength = calculateSignalStrength(dominantDirection, dominantConditionsMet, indicators.rsi);

  // shouldOpenTrade: only true if trade-mode conditions pass (stricter)
  const shouldOpenTrade = tradeResult.passed;

  const signal: Signal = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    stock,
    signalType: dominantDirection,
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
  };

  const tradeLabel = shouldOpenTrade ? '📊 TRADE' : '👁️ WATCH';

  return {
    symbol: stock,
    signal,
    buyConditions: buySignalResult.reasons,
    sellConditions: sellSignalResult.reasons,
    reason: `${dominantDirection} [${signalStrength}] ${tradeLabel}: ${signalResult.reasons.join(', ')} (${dominantConditionsMet}/6)`,
  };
}

export function isOppositeSignal(tradeSignalType: 'BUY' | 'SELL', newSignalType: 'BUY' | 'SELL'): boolean {
  return (tradeSignalType === 'BUY' && newSignalType === 'SELL') || (tradeSignalType === 'SELL' && newSignalType === 'BUY');
}
