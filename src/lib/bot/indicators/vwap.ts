// ============================================================
// VWAP (Volume Weighted Average Price) — intraday benchmark
// Average Volume — volume baseline for spike detection
// ============================================================

import type { Candle } from '../types';

/**
 * Calculate VWAP (Volume Weighted Average Price).
 * Uses typical price = (high + low + close) / 3 weighted by volume.
 * Returns the last close price if cumulative volume is zero.
 */
export function calculateVWAP(candles: Candle[]): number {
  if (candles.length === 0) return 0;

  // For intraday: use today's candles only
  // Typical price = (high + low + close) / 3
  let cumulativeTPV = 0; // typical price * volume
  let cumulativeVol = 0;

  for (const candle of candles) {
    const typicalPrice = (candle.high + candle.low + candle.close) / 3;
    cumulativeTPV += typicalPrice * candle.volume;
    cumulativeVol += candle.volume;
  }

  if (cumulativeVol === 0) return candles[candles.length - 1].close;
  return cumulativeTPV / cumulativeVol;
}

/**
 * Calculate the average volume over a given lookback period.
 * Returns 0 if the volume array is empty.
 */
export function calculateAvgVolume(volumes: number[], period: number = 20): number {
  if (volumes.length === 0) return 0;
  const slice = volumes.slice(-period);
  return slice.reduce((sum, v) => sum + v, 0) / slice.length;
}
