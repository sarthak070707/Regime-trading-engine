import type { Candle, Indicators } from './types';

// Calculate EMA (Exponential Moving Average)
export function calculateEMA(closes: number[], period: number): number {
  if (closes.length < period) return closes[closes.length - 1] || 0;
  
  const multiplier = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((sum, val) => sum + val, 0) / period;
  
  for (let i = period; i < closes.length; i++) {
    ema = (closes[i] - ema) * multiplier + ema;
  }
  
  return ema;
}

// Calculate RSI (Relative Strength Index)
export function calculateRSI(closes: number[], period: number = 14): number {
  if (closes.length < period + 1) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = closes.length - period; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

// Calculate ADX and DMI
export function calculateADXDMI(candles: Candle[], period: number = 14): { adx: number; plusDI: number; minusDI: number } {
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

export function calculateAvgVolume(volumes: number[], period: number = 20): number {
  if (volumes.length === 0) return 0;
  const slice = volumes.slice(-period);
  return slice.reduce((sum, v) => sum + v, 0) / slice.length;
}

// ============================================================
// ATR (Average True Range) — measures volatility
// ============================================================
export function calculateATR(candles: Candle[], period: number = 14): number {
  if (candles.length < 2) return 0;

  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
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

// ============================================================
// VWAP (Volume Weighted Average Price) — intraday benchmark
// ============================================================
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

export function calculateAllIndicators(candles: Candle[]): Indicators | null {
  if (candles.length < 25) return null;

  const closes = candles.map(c => c.close);
  const volumes = candles.map(c => c.volume);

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
