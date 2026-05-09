import type { Indicators, Signal, Candle } from './types';
import { v4 as uuid } from 'uuid';

export interface StrategyResult {
  signal: 'BUY' | 'SELL' | null;
  reason: string;
}

// Check buy conditions
function checkBuyConditions(
  price: number,
  indicators: Indicators,
  prevCandle: Candle | null
): { passed: boolean; reasons: string[] } {
  const reasons: string[] = [];

  // Trend: Price above EMA 9
  if (price <= indicators.ema9) {
    return { passed: false, reasons: ['Price below EMA9'] };
  }
  reasons.push('Price > EMA9 ✓');

  // Trend: EMA 9 above EMA 20
  if (indicators.ema9 <= indicators.ema20) {
    return { passed: false, reasons: ['EMA9 below EMA20'] };
  }
  reasons.push('EMA9 > EMA20 ✓');

  // Momentum: RSI > 55
  if (indicators.rsi <= 55) {
    return { passed: false, reasons: [`RSI ${indicators.rsi} <= 55`] };
  }
  reasons.push(`RSI ${indicators.rsi} > 55 ✓`);

  // Trend Strength: ADX > 20
  if (indicators.adx <= 20) {
    return { passed: false, reasons: [`ADX ${indicators.adx} <= 20`] };
  }
  reasons.push(`ADX ${indicators.adx} > 20 ✓`);

  // Direction: +DI > -DI
  if (indicators.plusDI <= indicators.minusDI) {
    return { passed: false, reasons: ['+DI <= -DI'] };
  }
  reasons.push('+DI > -DI ✓');

  // Volume: Current volume > average volume
  if (!indicators.volumeSpike) {
    return { passed: false, reasons: ['No volume spike'] };
  }
  reasons.push('Volume spike ✓');

  return { passed: true, reasons };
}

// Check sell conditions
function checkSellConditions(
  price: number,
  indicators: Indicators,
  prevCandle: Candle | null
): { passed: boolean; reasons: string[] } {
  const reasons: string[] = [];

  // Trend: Price below EMA 9
  if (price >= indicators.ema9) {
    return { passed: false, reasons: ['Price above EMA9'] };
  }
  reasons.push('Price < EMA9 ✓');

  // Trend: EMA 9 below EMA 20
  if (indicators.ema9 >= indicators.ema20) {
    return { passed: false, reasons: ['EMA9 above EMA20'] };
  }
  reasons.push('EMA9 < EMA20 ✓');

  // Momentum: RSI < 45
  if (indicators.rsi >= 45) {
    return { passed: false, reasons: [`RSI ${indicators.rsi} >= 45`] };
  }
  reasons.push(`RSI ${indicators.rsi} < 45 ✓`);

  // Trend Strength: ADX > 20
  if (indicators.adx <= 20) {
    return { passed: false, reasons: [`ADX ${indicators.adx} <= 20`] };
  }
  reasons.push(`ADX ${indicators.adx} > 20 ✓`);

  // Direction: -DI > +DI
  if (indicators.minusDI <= indicators.plusDI) {
    return { passed: false, reasons: ['-DI <= +DI'] };
  }
  reasons.push('-DI > +DI ✓');

  // Volume: Current volume > average volume
  if (!indicators.volumeSpike) {
    return { passed: false, reasons: ['No volume spike'] };
  }
  reasons.push('Volume spike ✓');

  return { passed: true, reasons };
}

// Calculate stop loss and target
function calculateLevels(
  signalType: 'BUY' | 'SELL',
  price: number,
  prevCandle: Candle | null,
  targetRatio: number = 2
): { stopLoss: number; target: number } {
  if (signalType === 'BUY') {
    // SL = previous candle low OR 1% below entry
    const candleSL = prevCandle ? prevCandle.low : price * 0.99;
    const percentSL = price * 0.99;
    const stopLoss = Math.min(candleSL, percentSL);
    const risk = price - stopLoss;
    const target = price + (risk * targetRatio);
    return { stopLoss: Math.round(stopLoss * 100) / 100, target: Math.round(target * 100) / 100 };
  } else {
    // SELL: SL = previous candle high OR 1% above entry
    const candleSL = prevCandle ? prevCandle.high : price * 1.01;
    const percentSL = price * 1.01;
    const stopLoss = Math.max(candleSL, percentSL);
    const risk = stopLoss - price;
    const target = price - (risk * targetRatio);
    return { stopLoss: Math.round(stopLoss * 100) / 100, target: Math.round(target * 100) / 100 };
  }
}

// Run strategy and generate signal
export function runStrategy(
  stock: string,
  price: number,
  indicators: Indicators,
  candles: Candle[],
  targetRatio: number = 2,
  lastSignalType: 'BUY' | 'SELL' | null = null
): { signal: Signal | null; reason: string } {
  const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : null;

  // Check buy conditions
  const buyResult = checkBuyConditions(price, indicators, prevCandle);
  if (buyResult.passed && lastSignalType !== 'BUY') {
    const { stopLoss, target } = calculateLevels('BUY', price, prevCandle, targetRatio);
    return {
      signal: {
        id: uuid(),
        stock,
        signalType: 'BUY',
        entryPrice: Math.round(price * 100) / 100,
        stopLoss,
        target,
        indicators,
        timeframe: '5m',
        timestamp: Date.now(),
      },
      reason: `BUY signal: ${buyResult.reasons.join(', ')}`,
    };
  }

  // Check sell conditions
  const sellResult = checkSellConditions(price, indicators, prevCandle);
  if (sellResult.passed && lastSignalType !== 'SELL') {
    const { stopLoss, target } = calculateLevels('SELL', price, prevCandle, targetRatio);
    return {
      signal: {
        id: uuid(),
        stock,
        signalType: 'SELL',
        entryPrice: Math.round(price * 100) / 100,
        stopLoss,
        target,
        indicators,
        timeframe: '5m',
        timestamp: Date.now(),
      },
      reason: `SELL signal: ${sellResult.reasons.join(', ')}`,
    };
  }

  return {
    signal: null,
    reason: buyResult.passed ? 'Duplicate BUY signal skipped' : sellResult.passed ? 'Duplicate SELL signal skipped' : 'No conditions met',
  };
}

// Check if opposite signal exists for open trade
export function isOppositeSignal(tradeSignalType: 'BUY' | 'SELL', newSignalType: 'BUY' | 'SELL'): boolean {
  return (
    (tradeSignalType === 'BUY' && newSignalType === 'SELL') ||
    (tradeSignalType === 'SELL' && newSignalType === 'BUY')
  );
}
