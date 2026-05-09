import type { Indicators, Signal, Candle } from './types';

export function checkBuyConditions(price: number, indicators: Indicators): { passed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (price <= indicators.ema9) return { passed: false, reasons: ['Price below EMA9'] };
  reasons.push('Price > EMA9 ✓');
  if (indicators.ema9 <= indicators.ema20) return { passed: false, reasons: ['EMA9 below EMA20'] };
  reasons.push('EMA9 > EMA20 ✓');
  if (indicators.rsi <= 55) return { passed: false, reasons: [`RSI ${indicators.rsi} <= 55`] };
  reasons.push(`RSI ${indicators.rsi} > 55 ✓`);
  if (indicators.adx <= 20) return { passed: false, reasons: [`ADX ${indicators.adx} <= 20`] };
  reasons.push(`ADX ${indicators.adx} > 20 ✓`);
  if (indicators.plusDI <= indicators.minusDI) return { passed: false, reasons: ['+DI <= -DI'] };
  reasons.push('+DI > -DI ✓');
  if (!indicators.volumeSpike) return { passed: false, reasons: ['No volume spike'] };
  reasons.push('Volume spike ✓');
  return { passed: true, reasons };
}

export function checkSellConditions(price: number, indicators: Indicators): { passed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (price >= indicators.ema9) return { passed: false, reasons: ['Price above EMA9'] };
  reasons.push('Price < EMA9 ✓');
  if (indicators.ema9 >= indicators.ema20) return { passed: false, reasons: ['EMA9 above EMA20'] };
  reasons.push('EMA9 < EMA20 ✓');
  if (indicators.rsi >= 45) return { passed: false, reasons: [`RSI ${indicators.rsi} >= 45`] };
  reasons.push(`RSI ${indicators.rsi} < 45 ✓`);
  if (indicators.adx <= 20) return { passed: false, reasons: [`ADX ${indicators.adx} <= 20`] };
  reasons.push(`ADX ${indicators.adx} > 20 ✓`);
  if (indicators.minusDI <= indicators.plusDI) return { passed: false, reasons: ['-DI <= +DI'] };
  reasons.push('-DI > +DI ✓');
  if (!indicators.volumeSpike) return { passed: false, reasons: ['No volume spike'] };
  reasons.push('Volume spike ✓');
  return { passed: true, reasons };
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
  const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : null;

  const buyResult = checkBuyConditions(price, indicators);
  if (buyResult.passed && lastSignalType !== 'BUY') {
    const { stopLoss, target } = calculateLevels('BUY', price, prevCandle, targetRatio);
    return {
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
      },
      reason: `BUY signal: ${buyResult.reasons.join(', ')}`,
    };
  }

  const sellResult = checkSellConditions(price, indicators);
  if (sellResult.passed && lastSignalType !== 'SELL') {
    const { stopLoss, target } = calculateLevels('SELL', price, prevCandle, targetRatio);
    return {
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
      },
      reason: `SELL signal: ${sellResult.reasons.join(', ')}`,
    };
  }

  return { signal: null, reason: 'No conditions met' };
}

export function isOppositeSignal(tradeSignalType: 'BUY' | 'SELL', newSignalType: 'BUY' | 'SELL'): boolean {
  return (tradeSignalType === 'BUY' && newSignalType === 'SELL') || (tradeSignalType === 'SELL' && newSignalType === 'BUY');
}
