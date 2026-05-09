import type { Candle, StockQuote } from './types';

const STOCK_BASE_PRICES: Record<string, number> = {
  RPOWER: 58.50, YESBANK: 22.40, SUZLON: 42.80, IFCI: 68.30, NMDC: 74.60,
  TATASTEEL: 152.30, SBIN: 828.50, HDFCBANK: 1642.00, RELIANCE: 2945.00, INFY: 1585.00,
  WIPRO: 482.00, ADANIENT: 2915.00, BANKBARODA: 258.70, PNB: 132.50, IDFCFIRSTB: 78.90,
};

function getVolatility(symbol: string): number {
  if (symbol.includes('BANK') || symbol === 'SBIN' || symbol === 'PNB' || symbol === 'BANKBARODA') return 0.004;
  if (symbol === 'RELIANCE' || symbol === 'HDFCBANK' || symbol === 'INFY') return 0.002;
  return 0.006;
}

const stockStates = new Map<string, { price: number; trend: number; trendDuration: number; volatility: number }>();

function initStockState(symbol: string) {
  if (!stockStates.has(symbol)) {
    stockStates.set(symbol, {
      price: STOCK_BASE_PRICES[symbol] || 100,
      trend: (Math.random() - 0.5) * 2,
      trendDuration: Math.floor(Math.random() * 20) + 5,
      volatility: getVolatility(symbol),
    });
  }
}

export function generatePriceTick(symbol: string): StockQuote {
  initStockState(symbol);
  const state = stockStates.get(symbol)!;
  
  state.trendDuration--;
  if (state.trendDuration <= 0) {
    state.trend = (Math.random() - 0.5) * 2;
    state.trendDuration = Math.floor(Math.random() * 30) + 10;
  }

  const trendBias = state.trend * 0.0003;
  const noise = (Math.random() - 0.5) * state.volatility;
  const prevPrice = state.price;
  state.price = Math.max(5, state.price * (1 + trendBias + noise));
  
  const priceChange = state.price - prevPrice;

  return {
    symbol,
    price: Math.round(state.price * 100) / 100,
    change: Math.round(priceChange * 100) / 100,
    changePercent: Math.round((priceChange / prevPrice) * 10000) / 100,
    volume: Math.floor(Math.random() * 5000000) + 500000,
    high: Math.round((state.price * (1 + Math.random() * 0.005)) * 100) / 100,
    low: Math.round((state.price * (1 - Math.random() * 0.005)) * 100) / 100,
    open: Math.round(prevPrice * 100) / 100,
  };
}

export function generateHistoricalCandles(symbol: string, count: number = 60): Candle[] {
  initStockState(symbol);
  const state = stockStates.get(symbol)!;
  const vol = getVolatility(symbol);
  const basePrice = STOCK_BASE_PRICES[symbol] || 100;
  let currentPrice = basePrice * (0.97 + Math.random() * 0.06);
  let trend = (Math.random() - 0.5) * 1.5;
  let trendDur = Math.floor(Math.random() * 15) + 5;
  const candles: Candle[] = [];
  const now = Date.now();
  const interval = 5 * 60 * 1000;

  for (let i = 0; i < count; i++) {
    trendDur--;
    if (trendDur <= 0) { trend = (Math.random() - 0.5) * 2; trendDur = Math.floor(Math.random() * 20) + 5; }
    const open = currentPrice;
    let high = open, low = open, close = open, volume = 0;
    for (let j = 0; j < 5; j++) {
      close = close * (1 + trend * 0.0003 + (Math.random() - 0.5) * vol);
      high = Math.max(high, close);
      low = Math.min(low, close);
      volume += Math.floor(Math.random() * 1000000) + 100000;
    }
    if (Math.random() < 0.15) volume = Math.floor(volume * 2.5);
    candles.push({ timestamp: now - (count - i) * interval, open, high, low, close, volume });
    currentPrice = close;
  }
  state.price = currentPrice;
  return candles;
}

export function getAvailableSymbols(): string[] {
  return Object.keys(STOCK_BASE_PRICES);
}
