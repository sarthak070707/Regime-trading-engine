import type { Indicators, Signal, SignalStrength, ScanResult, Candle } from './types';

// Minimum conditions to generate a signal (out of 6) — lowered from 5 to 4
const MIN_CONDITIONS_FOR_SIGNAL = 4;

// Minimum core conditions (out of 5 non-volume conditions) — lowered from 4 to 3
const MIN_CORE_CONDITIONS = 3;

// Signal cooldown: how long before a same-direction signal can be generated again (in ms)
// 5 minutes for 5m timeframe — allows fresh signals after cooldown
const SIGNAL_COOLDOWN_MS = 5 * 60 * 1000;

// ADX threshold — lowered from 18 to 15 for more sensitivity
const ADX_THRESHOLD = 15;

// RSI thresholds — more balanced
const RSI_BUY_THRESHOLD = 48;
const RSI_SELL_THRESHOLD = 52;

export function checkBuyConditions(price: number, indicators: Indicators): { passed: boolean; reasons: string[]; failedReasons: string[]; conditionsMet: number } {
  const reasons: string[] = [];
  const failedReasons: string[] = [];

  // Core conditions
  if (price > indicators.ema9) { reasons.push('Price > EMA9 ✓'); } else { failedReasons.push('Price below EMA9'); }
  if (indicators.ema9 > indicators.ema20) { reasons.push('EMA9 > EMA20 ✓'); } else { failedReasons.push('EMA9 below EMA20'); }
  if (indicators.rsi > RSI_BUY_THRESHOLD) { reasons.push(`RSI ${indicators.rsi.toFixed(1)} > ${RSI_BUY_THRESHOLD} ✓`); } else { failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} <= ${RSI_BUY_THRESHOLD}`); }
  if (indicators.adx > ADX_THRESHOLD) { reasons.push(`ADX ${indicators.adx.toFixed(1)} > ${ADX_THRESHOLD} ✓`); } else { failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= ${ADX_THRESHOLD}`); }
  if (indicators.plusDI > indicators.minusDI) { reasons.push('+DI > -DI ✓'); } else { failedReasons.push('+DI <= -DI'); }

  // Confirmation condition (nice to have)
  if (indicators.volumeSpike) { reasons.push('Volume spike ✓'); } else { failedReasons.push('No volume spike'); }

  const conditionsMet = reasons.length;

  // Count core conditions (non-volume)
  const coreConditionsMet = reasons.filter(r =>
    r.includes('EMA9') || r.includes('RSI') || r.includes('ADX') || r.includes('DI') || r.includes('Price')
  ).length;

  return {
    passed: conditionsMet >= MIN_CONDITIONS_FOR_SIGNAL && coreConditionsMet >= MIN_CORE_CONDITIONS,
    reasons,
    failedReasons,
    conditionsMet,
  };
}

export function checkSellConditions(price: number, indicators: Indicators): { passed: boolean; reasons: string[]; failedReasons: string[]; conditionsMet: number } {
  const reasons: string[] = [];
  const failedReasons: string[] = [];

  // Core conditions
  if (price < indicators.ema9) { reasons.push('Price < EMA9 ✓'); } else { failedReasons.push('Price above EMA9'); }
  if (indicators.ema9 < indicators.ema20) { reasons.push('EMA9 < EMA20 ✓'); } else { failedReasons.push('EMA9 above EMA20'); }
  if (indicators.rsi < RSI_SELL_THRESHOLD) { reasons.push(`RSI ${indicators.rsi.toFixed(1)} < ${RSI_SELL_THRESHOLD} ✓`); } else { failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} >= ${RSI_SELL_THRESHOLD}`); }
  if (indicators.adx > ADX_THRESHOLD) { reasons.push(`ADX ${indicators.adx.toFixed(1)} > ${ADX_THRESHOLD} ✓`); } else { failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= ${ADX_THRESHOLD}`); }
  if (indicators.minusDI > indicators.plusDI) { reasons.push('-DI > +DI ✓'); } else { failedReasons.push('-DI <= +DI'); }

  // Confirmation condition
  if (indicators.volumeSpike) { reasons.push('Volume spike ✓'); } else { failedReasons.push('No volume spike'); }

  const conditionsMet = reasons.length;
  const coreConditionsMet = reasons.filter(r =>
    r.includes('EMA9') || r.includes('RSI') || r.includes('ADX') || r.includes('DI') || r.includes('Price')
  ).length;

  return {
    passed: conditionsMet >= MIN_CONDITIONS_FOR_SIGNAL && coreConditionsMet >= MIN_CORE_CONDITIONS,
    reasons,
    failedReasons,
    conditionsMet,
  };
}

/**
 * Calculate signal strength based on conditions met and RSI range.
 *
 * BUY: STRONG = all 6 conditions + RSI in optimal range (55-75)
 *      MODERATE = 5+ conditions met (including core 3+)
 *      WEAK = exactly MIN_CONDITIONS_FOR_SIGNAL conditions
 *
 * SELL: STRONG = all 6 conditions + RSI in optimal range (25-45)
 *       MODERATE = 5+ conditions met
 *       WEAK = exactly MIN_CONDITIONS_FOR_SIGNAL conditions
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
 * Detailed strategy with cooldown-based signal blocking.
 *
 * Signal blocking logic (IMPROVED):
 * - If last signal was same direction AND within cooldown period (5 min), block
 * - If last signal was same direction BUT cooldown expired, ALLOW new signal
 * - If last signal was opposite direction, always allow (opposite signals close existing trades)
 * - If no last signal, allow freely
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
  const now = Date.now();
  const isCooldownActive = lastSignalTimestamp > 0 && (now - lastSignalTimestamp) < SIGNAL_COOLDOWN_MS;

  // Check buy conditions
  const buyResult = checkBuyConditions(price, indicators);
  const buyConditionsMet = buyResult.conditionsMet;

  if (buyResult.passed) {
    // Block only if same direction AND within cooldown
    if (lastSignalType === 'BUY' && isCooldownActive) {
      // BUY signal blocked by cooldown — but still report it for UI visibility
      const remainingCooldown = Math.ceil((SIGNAL_COOLDOWN_MS - (now - lastSignalTimestamp)) / 1000);
      return {
        symbol: stock,
        signal: null,
        buyConditions: buyResult.reasons,
        sellConditions: [],
        reason: `BUY cooldown: ${remainingCooldown}s remaining (${buyConditionsMet}/6 conditions met)`,
      };
    }

    const { stopLoss, target } = calculateLevels('BUY', price, prevCandle, targetRatio);
    const signalStrength = calculateSignalStrength('BUY', buyConditionsMet, indicators.rsi);
    return {
      symbol: stock,
      signal: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        stock,
        signalType: 'BUY',
        entryPrice: Math.round(price * 100) / 100,
        stopLoss,
        target,
        indicators,
        timeframe: '5m',
        timestamp: Date.now(),
        signalStrength,
        conditionsPassed: buyResult.reasons,
        conditionsFailed: buyResult.failedReasons,
      },
      buyConditions: buyResult.reasons,
      sellConditions: [],
      reason: `BUY [${signalStrength}]: ${buyResult.reasons.join(', ')}`,
    };
  }

  // Check sell conditions
  const sellResult = checkSellConditions(price, indicators);
  const sellConditionsMet = sellResult.conditionsMet;

  if (sellResult.passed) {
    // Block only if same direction AND within cooldown
    if (lastSignalType === 'SELL' && isCooldownActive) {
      const remainingCooldown = Math.ceil((SIGNAL_COOLDOWN_MS - (now - lastSignalTimestamp)) / 1000);
      return {
        symbol: stock,
        signal: null,
        buyConditions: [],
        sellConditions: sellResult.reasons,
        reason: `SELL cooldown: ${remainingCooldown}s remaining (${sellConditionsMet}/6 conditions met)`,
      };
    }

    const { stopLoss, target } = calculateLevels('SELL', price, prevCandle, targetRatio);
    const signalStrength = calculateSignalStrength('SELL', sellConditionsMet, indicators.rsi);
    return {
      symbol: stock,
      signal: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        stock,
        signalType: 'SELL',
        entryPrice: Math.round(price * 100) / 100,
        stopLoss,
        target,
        indicators,
        timeframe: '5m',
        timestamp: Date.now(),
        signalStrength,
        conditionsPassed: sellResult.reasons,
        conditionsFailed: sellResult.failedReasons,
      },
      buyConditions: [],
      sellConditions: sellResult.reasons,
      reason: `SELL [${signalStrength}]: ${sellResult.reasons.join(', ')}`,
    };
  }

  // No signal - provide brief reason
  let reason: string;
  const nearBuy = buyConditionsMet >= 3;
  const nearSell = sellConditionsMet >= 3;

  if (lastSignalType === 'BUY') {
    reason = nearSell
      ? `BUY active. Sell ${sellConditionsMet}/6 met`
      : `BUY active. Watching for SELL`;
  } else if (lastSignalType === 'SELL') {
    reason = nearBuy
      ? `SELL active. Buy ${buyConditionsMet}/6 met`
      : `SELL active. Watching for BUY`;
  } else {
    reason = nearBuy
      ? `Buy ${buyConditionsMet}/6 met (${buyResult.failedReasons.slice(0, 2).join(', ')})`
      : nearSell
        ? `Sell ${sellConditionsMet}/6 met (${sellResult.failedReasons.slice(0, 2).join(', ')})`
        : `Buy ${buyConditionsMet}/6 | Sell ${sellConditionsMet}/6`;
  }

  return {
    symbol: stock,
    signal: null,
    buyConditions: buyResult.reasons,
    sellConditions: sellResult.reasons,
    reason,
  };
}

export function isOppositeSignal(tradeSignalType: 'BUY' | 'SELL', newSignalType: 'BUY' | 'SELL'): boolean {
  return (tradeSignalType === 'BUY' && newSignalType === 'SELL') || (tradeSignalType === 'SELL' && newSignalType === 'BUY');
}
