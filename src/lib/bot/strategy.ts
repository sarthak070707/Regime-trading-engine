// Backward-compatible re-export from the new domain-organized structure
export { generateSignal as runDetailedStrategy, checkBuyConditions, checkSellConditions, checkExitConditions, isOppositeSignal } from './engine/signalEngine';

// Legacy compatibility: runStrategy wraps generateSignal
import { generateSignal, checkBuyConditions, checkSellConditions } from './engine/signalEngine';
import type { Indicators, Signal, SignalType, Candle, ScanResult } from './types';
import { evaluateRegime } from './engine/regimeEngine';
import type { OpeningRange } from './engine/regimeEngine';

export function runStrategy(
  stock: string,
  price: number,
  indicators: Indicators,
  candles: Candle[],
  targetRatio: number = 2,
  lastSignalType: SignalType | null = null
): { signal: Signal | null; reason: string } {
  // Determine intended direction for regime check
  const buyResult = checkBuyConditions(price, indicators, 'signal');
  const sellResult = checkSellConditions(price, indicators, 'signal');
  const intendedDirection: 'BUY' | 'SELL' = buyResult.conditionsMet >= sellResult.conditionsMet ? 'BUY' : 'SELL';

  const regimeInfo = evaluateRegime(indicators, candles, price, intendedDirection, null);
  const result = generateSignal(stock, price, indicators, candles, regimeInfo, targetRatio, lastSignalType);
  return { signal: result.signal, reason: result.reason };
}
