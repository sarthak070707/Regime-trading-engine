// ============================================================
// ADX / DMI (Average Directional Index / Directional Movement Index)
// Trend strength and direction indicators
// ============================================================

import type { Candle } from '../types';

/**
 * Calculate ADX and DMI.
 * Returns the ADX value, plus DI, and minus DI.
 * Defaults to adx=0, plusDI=50, minusDI=50 if insufficient data.
 */
export function calculateADXDMI(
  candles: Candle[],
  period: number = 14,
): { adx: number; plusDI: number; minusDI: number } {
  if (candles.length < period + 1) return { adx: 0, plusDI: 50, minusDI: 50 };

  const trueRanges: number[] = [];
  const plusDMs: number[] = [];
  const minusDMs: number[] = [];

  for (let i = 1; i < candles.length; i++) {
    const high = candles[i].high;
    const low = candles[i].low;
    const prevHigh = candles[i - 1].high;
    const prevLow = candles[i - 1].low;
    const prevClose = candles[i - 1].close;

    const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
    trueRanges.push(tr);

    const upMove = high - prevHigh;
    const downMove = prevLow - low;
    plusDMs.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDMs.push(downMove > upMove && downMove > 0 ? downMove : 0);
  }

  if (trueRanges.length < period) return { adx: 0, plusDI: 50, minusDI: 50 };

  let smoothedTR = trueRanges.slice(0, period).reduce((s, v) => s + v, 0);
  let smoothedPlusDM = plusDMs.slice(0, period).reduce((s, v) => s + v, 0);
  let smoothedMinusDM = minusDMs.slice(0, period).reduce((s, v) => s + v, 0);

  const dxValues: number[] = [];

  for (let i = period; i < trueRanges.length; i++) {
    smoothedTR = smoothedTR - (smoothedTR / period) + trueRanges[i];
    smoothedPlusDM = smoothedPlusDM - (smoothedPlusDM / period) + plusDMs[i];
    smoothedMinusDM = smoothedMinusDM - (smoothedMinusDM / period) + minusDMs[i];

    const plusDI = (smoothedPlusDM / smoothedTR) * 100;
    const minusDI = (smoothedMinusDM / smoothedTR) * 100;
    const diSum = plusDI + minusDI;
    const dx = diSum !== 0 ? (Math.abs(plusDI - minusDI) / diSum) * 100 : 0;
    dxValues.push(dx);
  }

  let adx = 0;
  if (dxValues.length >= period) {
    adx = dxValues.slice(-period).reduce((s, v) => s + v, 0) / period;
  } else if (dxValues.length > 0) {
    adx = dxValues.reduce((s, v) => s + v, 0) / dxValues.length;
  }

  const latestPlusDI = smoothedTR > 0 ? (smoothedPlusDM / smoothedTR) * 100 : 50;
  const latestMinusDI = smoothedTR > 0 ? (smoothedMinusDM / smoothedTR) * 100 : 50;

  return {
    adx: Math.round(adx * 100) / 100,
    plusDI: Math.round(latestPlusDI * 100) / 100,
    minusDI: Math.round(latestMinusDI * 100) / 100,
  };
}
