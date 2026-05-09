import type { Indicators, Signal, SignalStrength, ScanResult, Candle } from './types';

export function checkBuyConditions(price: number, indicators: Indicators): { passed: boolean; reasons: string[]; failedReasons: string[] } {
  const reasons: string[] = [];
  const failedReasons: string[] = [];
  if (price > indicators.ema9) { reasons.push('Price > EMA9 ✓'); } else { failedReasons.push('Price below EMA9'); }
  if (indicators.ema9 > indicators.ema20) { reasons.push('EMA9 > EMA20 ✓'); } else { failedReasons.push('EMA9 below EMA20'); }
  if (indicators.rsi > 55) { reasons.push(`RSI ${indicators.rsi.toFixed(1)} > 55 ✓`); } else { failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} <= 55`); }
  if (indicators.adx > 20) { reasons.push(`ADX ${indicators.adx.toFixed(1)} > 20 ✓`); } else { failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= 20`); }
  if (indicators.plusDI > indicators.minusDI) { reasons.push('+DI > -DI ✓'); } else { failedReasons.push('+DI <= -DI'); }
  if (indicators.volumeSpike) { reasons.push('Volume spike ✓'); } else { failedReasons.push('No volume spike'); }
  return { passed: reasons.length === 6, reasons, failedReasons };
}

export function checkSellConditions(price: number, indicators: Indicators): { passed: boolean; reasons: string[]; failedReasons: string[] } {
  const reasons: string[] = [];
  const failedReasons: string[] = [];
  if (price < indicators.ema9) { reasons.push('Price < EMA9 ✓'); } else { failedReasons.push('Price above EMA9'); }
  if (indicators.ema9 < indicators.ema20) { reasons.push('EMA9 < EMA20 ✓'); } else { failedReasons.push('EMA9 above EMA20'); }
  if (indicators.rsi < 45) { reasons.push(`RSI ${indicators.rsi.toFixed(1)} < 45 ✓`); } else { failedReasons.push(`RSI ${indicators.rsi.toFixed(1)} >= 45`); }
  if (indicators.adx > 20) { reasons.push(`ADX ${indicators.adx.toFixed(1)} > 20 ✓`); } else { failedReasons.push(`ADX ${indicators.adx.toFixed(1)} <= 20`); }
  if (indicators.minusDI > indicators.plusDI) { reasons.push('-DI > +DI ✓'); } else { failedReasons.push('-DI <= +DI'); }
  if (indicators.volumeSpike) { reasons.push('Volume spike ✓'); } else { failedReasons.push('No volume spike'); }
  return { passed: reasons.length === 6, reasons, failedReasons };
}

/**
 * Calculate signal strength based on conditions met and RSI range.
 * 
 * BUY: STRONG = all 6 conditions + RSI in optimal range (60-75)
 *      MODERATE = 5 conditions met OR all 6 but RSI borderline (55-60 or 75-80)
 *      WEAK = 4 conditions met
 * 
 * SELL: STRONG = all 6 conditions + RSI in optimal range (25-40)
 *       MODERATE = 5 conditions met OR all 6 but RSI borderline (40-45 or 20-25)
 *       WEAK = 4 conditions met
 */
function calculateSignalStrength(
  signalType: 'BUY' | 'SELL',
  conditionsMet: number,
  rsi: number
): SignalStrength {
  if (signalType === 'BUY') {
    if (conditionsMet === 6 && rsi >= 60 && rsi <= 75) return 'STRONG';
    if (conditionsMet === 6 || conditionsMet === 5) return 'MODERATE';
    if (conditionsMet === 4) return 'WEAK';
    return 'WEAK';
  } else {
    if (conditionsMet === 6 && rsi >= 25 && rsi <= 40) return 'STRONG';
    if (conditionsMet === 6 || conditionsMet === 5) return 'MODERATE';
    if (conditionsMet === 4) return 'WEAK';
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
 * Detailed strategy that returns scan result with per-condition breakdown
 * and signal strength classification.
 */
export function runDetailedStrategy(
  stock: string,
  price: number,
  indicators: Indicators,
  candles: Candle[],
  targetRatio: number = 2,
  lastSignalType: 'BUY' | 'SELL' | null = null
): ScanResult {
  const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : null;

  // Check buy conditions
  const buyResult = checkBuyConditions(price, indicators);
  const buyConditionsMet = buyResult.reasons.length;

  if (buyResult.passed && lastSignalType !== 'BUY') {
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
  const sellConditionsMet = sellResult.reasons.length;

  if (sellResult.passed && lastSignalType !== 'SELL') {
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

  // No signal - provide detailed failure reasons
  let reason: string;
  if (lastSignalType === 'BUY') {
    reason = `Last signal was BUY. Buy blocked (duplicate). Sell: ${sellResult.failedReasons.join('; ')}`;
  } else if (lastSignalType === 'SELL') {
    reason = `Last signal was SELL. Sell blocked (duplicate). Buy: ${buyResult.failedReasons.join('; ')}`;
  } else {
    reason = `Buy failed: ${buyResult.failedReasons.join('; ')} | Sell failed: ${sellResult.failedReasons.join('; ')}`;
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
