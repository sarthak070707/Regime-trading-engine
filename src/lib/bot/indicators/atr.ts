// ============================================================
// ATR (Average True Range) — measures volatility
// ============================================================

import type { Candle } from '../types';

/**
 * Calculate ATR using Wilder's smoothing.
 * Returns 0 if there are fewer than 2 candles.
 * Falls back to a simple average if there are not enough data points for the period.
 */
export function calculateATR(candles: Candle[], period: number = 14): number {
  if (candles.length < 2) return 0;

  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close),
    );
    trueRanges.push(tr);
  }

  if (trueRanges.length < period) {
    // Not enough data, return simple average
    return trueRanges.length > 0
      ? trueRanges.reduce((s, v) => s + v, 0) / trueRanges.length
      : 0;
  }

  // Wilder's smoothing (same as ADX)
  let atr = trueRanges.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
  }

  return atr;
}
