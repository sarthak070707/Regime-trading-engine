import type { Candle, StockQuote } from './types';

// Simulated stock data base prices for NSE stocks
const STOCK_BASE_PRICES: Record<string, number> = {
  RPOWER: 58.50,
  YESBANK: 22.40,
  SUZLON: 42.80,
  IFCI: 68.30,
  NMDC: 74.60,
  TATASTEEL: 152.30,
  SBIN: 828.50,
  HDFCBANK: 1642.00,
  RELIANCE: 2945.00,
  INFY: 1585.00,
  WIPRO: 482.00,
  ADANIENT: 2915.00,
  BANKBARODA: 258.70,
  PNB: 132.50,
  IDFCFIRSTB: 78.90,
};

// Volatility multiplier for each stock type
function getVolatility(symbol: string): number {
  if (symbol.includes('BANK') || symbol === 'SBIN' || symbol === 'PNB' || symbol === 'BANKBARODA') return 0.004;
  if (symbol === 'RELIANCE' || symbol === 'HDFCBANK' || symbol === 'INFY') return 0.002;
  return 0.006; // Higher volatility for small caps
}

// Stock state for simulation
const stockStates: Map<string, {
  price: number;
  trend: number; // -1 to 1 (bearish to bullish)
  trendDuration: number;
  volatility: number;
}> = new Map();

// Initialize stock states
function initStockState(symbol: string) {
  if (!stockStates.has(symbol)) {
    const basePrice = STOCK_BASE_PRICES[symbol] || 100;
    stockStates.set(symbol, {
      price: basePrice,
      trend: (Math.random() - 0.5) * 2, // Random initial trend
      trendDuration: Math.floor(Math.random() * 20) + 5,
      volatility: getVolatility(symbol),
    });
  }
}

// Generate a simulated price tick
export function generatePriceTick(symbol: string): StockQuote {
  initStockState(symbol);
  const state = stockStates.get(symbol)!;
  
  // Occasionally change trend
  state.trendDuration--;
  if (state.trendDuration <= 0) {
    state.trend = (Math.random() - 0.5) * 2;
    state.trendDuration = Math.floor(Math.random() * 30) + 10;
  }

  // Random walk with trend bias
  const trendBias = state.trend * 0.0003;
  const noise = (Math.random() - 0.5) * state.volatility;
  const change = trendBias + noise;
  
  const prevPrice = state.price;
  state.price = state.price * (1 + change);
  
  // Ensure price doesn't go too low
  if (state.price < 5) state.price = 5;
  
  const priceChange = state.price - prevPrice;
  const changePercent = (priceChange / prevPrice) * 100;

  return {
    symbol,
    price: Math.round(state.price * 100) / 100,
    change: Math.round(priceChange * 100) / 100,
    changePercent: Math.round(changePercent * 100) / 100,
    volume: Math.floor(Math.random() * 5000000) + 500000,
    high: Math.round((state.price * (1 + Math.random() * 0.005)) * 100) / 100,
    low: Math.round((state.price * (1 - Math.random() * 0.005)) * 100) / 100,
    open: Math.round(prevPrice * 100) / 100,
  };
}

// Generate candle data for historical simulation
export function generateHistoricalCandles(symbol: string, count: number = 60): Candle[] {
  initStockState(symbol);
  const state = stockStates.get(symbol)!;
  const candles: Candle[] = [];
  
  // Reset price temporarily
  const originalPrice = state.price;
  const basePrice = STOCK_BASE_PRICES[symbol] || 100;
  let currentPrice = basePrice * (0.97 + Math.random() * 0.06); // Start near base
  let trend = (Math.random() - 0.5) * 1.5;
  let trendDur = Math.floor(Math.random() * 15) + 5;
  const vol = getVolatility(symbol);

  const now = Date.now();
  const candleInterval = 5 * 60 * 1000; // 5 minutes

  for (let i = 0; i < count; i++) {
    trendDur--;
    if (trendDur <= 0) {
      trend = (Math.random() - 0.5) * 2;
      trendDur = Math.floor(Math.random() * 20) + 5;
    }

    const open = currentPrice;
    const moves = 5; // 5 ticks per candle
    let high = open;
    let low = open;
    let close = open;
    let volume = 0;

    for (let j = 0; j < moves; j++) {
      const trendBias = trend * 0.0003;
      const noise = (Math.random() - 0.5) * vol;
      const change = trendBias + noise;
      close = close * (1 + change);
      high = Math.max(high, close);
      low = Math.min(low, close);
      volume += Math.floor(Math.random() * 1000000) + 100000;
    }

    // Occasionally create volume spikes
    if (Math.random() < 0.15) {
      volume *= 2.5;
    }

    candles.push({
      timestamp: now - (count - i) * candleInterval,
      open: Math.round(open * 100) / 100,
      high: Math.round(high * 100) / 100,
      low: Math.round(low * 100) / 100,
      close: Math.round(close * 100) / 100,
      volume,
    });

    currentPrice = close;
  }

  // Update the state price to match the last candle
  state.price = currentPrice;

  return candles;
}

// Generate a new candle from recent ticks
export function generateCandleFromQuote(quote: StockQuote, timestamp: number): Candle {
  // Simulate candle OHLC with some variation
  const spread = quote.price * 0.002;
  return {
    timestamp,
    open: quote.open,
    high: Math.max(quote.high, quote.price),
    low: Math.min(quote.low, quote.price),
    close: quote.price,
    volume: quote.volume,
  };
}

// Get all available stock symbols
export function getAvailableSymbols(): string[] {
  return Object.keys(STOCK_BASE_PRICES);
}
