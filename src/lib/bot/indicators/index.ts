// ============================================================
// Indicators — barrel export & aggregate calculator
// ============================================================

import type { Candle, Indicators } from '../types';

import { calculateEMA, calculateRSI } from './ema';
import { calculateADXDMI } from './adx';
import { calculateATR } from './atr';
import { calculateVWAP, calculateAvgVolume } from './vwap';

// Re-export every individual indicator so consumers can import
// from either `./indicators` or `./indicators/<domain>`.
export { calculateEMA, calculateRSI } from './ema';
export { calculateADXDMI } from './adx';
export { calculateATR } from './atr';
export { calculateVWAP, calculateAvgVolume } from './vwap';

/**
 * Compute the full indicator set from a candle array.
 * Returns `null` when there are fewer than 25 candles (insufficient data).
 */
export function calculateAllIndicators(candles: Candle[]): Indicators | null {
  if (candles.length < 25) return null;

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  const rsi = calculateRSI(closes);
  const ema9 = calculateEMA(closes, 9);
  const ema20 = calculateEMA(closes, 20);
  const { adx, plusDI, minusDI } = calculateADXDMI(candles);
  const currentVolume = volumes[volumes.length - 1];
  const avgVolume = calculateAvgVolume(volumes);
  const volumeSpike = currentVolume > avgVolume * 1.1;
  const atr = calculateATR(candles);
  const vwap = calculateVWAP(candles);

  return {
    rsi: Math.round(rsi * 100) / 100,
    ema9: Math.round(ema9 * 100) / 100,
    ema20: Math.round(ema20 * 100) / 100,
    adx,
    plusDI,
    minusDI,
    volumeSpike,
    currentVolume,
    avgVolume: Math.round(avgVolume),
    atr: Math.round(atr * 100) / 100,
    vwap: Math.round(vwap * 100) / 100,
  };
}
