import type { Candle, StockQuote } from './types';

// ============================================================
// NSE Stock Symbol Mapping (Yahoo Finance uses .NS suffix)
// ============================================================

export const NSE_SYMBOLS: Record<string, { yahoo: string; name: string; basePrice: number }> = {
  RELIANCE:    { yahoo: 'RELIANCE.NS',    name: 'Reliance Industries',   basePrice: 1435 },
  SBIN:        { yahoo: 'SBIN.NS',        name: 'State Bank of India',   basePrice: 1019 },
  TATASTEEL:   { yahoo: 'TATASTEEL.NS',   name: 'Tata Steel',            basePrice: 152 },
  HDFCBANK:    { yahoo: 'HDFCBANK.NS',    name: 'HDFC Bank',             basePrice: 1642 },
  INFY:        { yahoo: 'INFY.NS',        name: 'Infosys',               basePrice: 1585 },
  WIPRO:       { yahoo: 'WIPRO.NS',       name: 'Wipro',                 basePrice: 482 },
  ICICIBANK:   { yahoo: 'ICICIBANK.NS',   name: 'ICICI Bank',            basePrice: 1245 },
  TCS:         { yahoo: 'TCS.NS',         name: 'Tata Consultancy',      basePrice: 3540 },
  AXISBANK:    { yahoo: 'AXISBANK.NS',    name: 'Axis Bank',             basePrice: 1125 },
  KOTAKBANK:   { yahoo: 'KOTAKBANK.NS',   name: 'Kotak Mahindra Bank',   basePrice: 1780 },
  ADANIENT:    { yahoo: 'ADANIENT.NS',    name: 'Adani Enterprises',      basePrice: 2915 },
  BAJFINANCE:  { yahoo: 'BAJFINANCE.NS',  name: 'Bajaj Finance',         basePrice: 7120 },
  MARUTI:      { yahoo: 'MARUTI.NS',      name: 'Maruti Suzuki',         basePrice: 12450 },
  SUNPHARMA:   { yahoo: 'SUNPHARMA.NS',   name: 'Sun Pharma',            basePrice: 1780 },
  HCLTECH:     { yahoo: 'HCLTECH.NS',     name: 'HCL Technologies',      basePrice: 1645 },
  RPOWER:      { yahoo: 'RPOWER.NS',      name: 'Reliance Power',        basePrice: 58 },
  YESBANK:     { yahoo: 'YESBANK.NS',     name: 'Yes Bank',              basePrice: 22 },
  SUZLON:      { yahoo: 'SUZLON.NS',      name: 'Suzlon Energy',         basePrice: 42 },
  IFCI:        { yahoo: 'IFCI.NS',        name: 'IFCI Ltd',              basePrice: 68 },
  NMDC:        { yahoo: 'NMDC.NS',        name: 'NMDC Ltd',              basePrice: 74 },
  BANKBARODA:  { yahoo: 'BANKBARODA.NS',  name: 'Bank of Baroda',        basePrice: 258 },
  PNB:         { yahoo: 'PNB.NS',         name: 'Punjab National Bank',  basePrice: 132 },
  IDFCFIRSTB:  { yahoo: 'IDFCFIRSTB.NS',  name: 'IDFC First Bank',       basePrice: 78 },
};

// ============================================================
// Yahoo Finance API Client
// ============================================================

const YF_BASE = 'https://query2.finance.yahoo.com';
const YF_HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };

// Cache for API responses to avoid rate limiting
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const quoteCache = new Map<string, CacheEntry<StockQuote>>();
const candleCache = new Map<string, CacheEntry<Candle[]>>();
const CACHE_TTL = 10_000; // 10 seconds for quotes
const CANDLE_CACHE_TTL = 30_000; // 30 seconds for candles

let lastApiCallTime = 0;
const MIN_API_INTERVAL = 1500; // Min 1.5s between API calls

async function rateLimitedFetch(url: string): Promise<Response> {
  const now = Date.now();
  const timeSinceLastCall = now - lastApiCallTime;
  if (timeSinceLastCall < MIN_API_INTERVAL) {
    await new Promise(r => setTimeout(r, MIN_API_INTERVAL - timeSinceLastCall));
  }
  lastApiCallTime = Date.now();
  return fetch(url, { headers: YF_HEADERS });
}

// ============================================================
// Fetch live quote from Yahoo Finance
// ============================================================

export async function fetchLiveQuote(symbol: string): Promise<StockQuote | null> {
  const mapping = NSE_SYMBOLS[symbol];
  if (!mapping) return null;

  // Check cache
  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  try {
    const url = `${YF_BASE}/v8/finance/chart/${mapping.yahoo}?interval=5m&range=1d`;
    const res = await rateLimitedFetch(url);

    if (!res.ok) {
      console.warn(`[market-data] Yahoo Finance API returned ${res.status} for ${symbol}`);
      return cached?.data ?? generateFallbackQuote(symbol);
    }

    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (!result) return cached?.data ?? generateFallbackQuote(symbol);

    const meta = result.meta;
    const quote: StockQuote = {
      symbol,
      price: meta.regularMarketPrice ?? 0,
      change: (meta.regularMarketPrice ?? 0) - (meta.previousClose ?? 0),
      changePercent: meta.previousClose ? ((meta.regularMarketPrice - meta.previousClose) / meta.previousClose) * 100 : 0,
      volume: meta.regularMarketVolume ?? 0,
      high: meta.regularMarketDayHigh ?? 0,
      low: meta.regularMarketDayLow ?? 0,
      open: meta.chartPreviousClose ?? meta.regularMarketPrice ?? 0,
    };

    quoteCache.set(symbol, { data: quote, timestamp: Date.now() });
    return quote;
  } catch (error) {
    console.error(`[market-data] Error fetching quote for ${symbol}:`, error);
    return cached?.data ?? generateFallbackQuote(symbol);
  }
}

// ============================================================
// Fetch historical candles from Yahoo Finance
// ============================================================

export async function fetchHistoricalCandles(symbol: string, interval: string = '5m', range: string = '5d'): Promise<Candle[]> {
  const mapping = NSE_SYMBOLS[symbol];
  if (!mapping) return generateFallbackCandles(symbol, 60);

  const cacheKey = `${symbol}-${interval}`;
  const cached = candleCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CANDLE_CACHE_TTL) {
    return cached.data;
  }

  try {
    const url = `${YF_BASE}/v8/finance/chart/${mapping.yahoo}?interval=${interval}&range=${range}`;
    const res = await rateLimitedFetch(url);

    if (!res.ok) {
      console.warn(`[market-data] Yahoo Finance API returned ${res.status} for ${symbol} candles`);
      return cached?.data ?? generateFallbackCandles(symbol, 60);
    }

    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (!result) return cached?.data ?? generateFallbackCandles(symbol, 60);

    const timestamps = result.timestamp || [];
    const quotes = result.indicators?.quote?.[0];
    if (!quotes) return cached?.data ?? generateFallbackCandles(symbol, 60);

    const candles: Candle[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const open = quotes.open?.[i];
      const high = quotes.high?.[i];
      const low = quotes.low?.[i];
      const close = quotes.close?.[i];
      const volume = quotes.volume?.[i];

      // Skip candles with null values
      if (open == null || high == null || low == null || close == null || volume == null) continue;
      // Skip zero-volume candles (pre-market)
      if (volume === 0 && close === open) continue;

      candles.push({
        timestamp: timestamps[i] * 1000, // Convert to milliseconds
        open: Math.round(open * 100) / 100,
        high: Math.round(high * 100) / 100,
        low: Math.round(low * 100) / 100,
        close: Math.round(close * 100) / 100,
        volume: Math.floor(volume),
      });
    }

    if (candles.length < 5) {
      return cached?.data ?? generateFallbackCandles(symbol, 60);
    }

    candleCache.set(cacheKey, { data: candles, timestamp: Date.now() });
    return candles;
  } catch (error) {
    console.error(`[market-data] Error fetching candles for ${symbol}:`, error);
    return cached?.data ?? generateFallbackCandles(symbol, 60);
  }
}

// ============================================================
// Fetch quotes for multiple stocks (batch)
// ============================================================

export async function fetchLiveQuotes(symbols: string[]): Promise<StockQuote[]> {
  const quotes: StockQuote[] = [];

  // Fetch sequentially to avoid rate limiting
  for (const symbol of symbols) {
    const quote = await fetchLiveQuote(symbol);
    if (quote) quotes.push(quote);
  }

  return quotes;
}

// ============================================================
// Fallback simulated data (used when API is unavailable)
// ============================================================

const stockStates = new Map<string, { price: number; trend: number; trendDuration: number }>();

function initFallbackState(symbol: string) {
  if (!stockStates.has(symbol)) {
    const mapping = NSE_SYMBOLS[symbol];
    stockStates.set(symbol, {
      price: mapping?.basePrice ?? 100,
      trend: (Math.random() - 0.5) * 2,
      trendDuration: Math.floor(Math.random() * 20) + 5,
    });
  }
}

function generateFallbackQuote(symbol: string): StockQuote {
  initFallbackState(symbol);
  const state = stockStates.get(symbol)!;
  const mapping = NSE_SYMBOLS[symbol];
  const vol = mapping && mapping.basePrice > 500 ? 0.002 : 0.006;

  state.trendDuration--;
  if (state.trendDuration <= 0) {
    state.trend = (Math.random() - 0.5) * 2;
    state.trendDuration = Math.floor(Math.random() * 30) + 10;
  }

  const trendBias = state.trend * 0.0003;
  const noise = (Math.random() - 0.5) * vol;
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

function generateFallbackCandles(symbol: string, count: number = 60): Candle[] {
  initFallbackState(symbol);
  const mapping = NSE_SYMBOLS[symbol];
  const vol = mapping && mapping.basePrice > 500 ? 0.002 : 0.006;
  let currentPrice = mapping?.basePrice ?? 100;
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
  return candles;
}

// ============================================================
// Synchronous versions (for compatibility / fallback)
// ============================================================

export function generatePriceTick(symbol: string): StockQuote {
  initFallbackState(symbol);
  const state = stockStates.get(symbol)!;
  const mapping = NSE_SYMBOLS[symbol];
  const vol = mapping && mapping.basePrice > 500 ? 0.002 : 0.006;

  state.trendDuration--;
  if (state.trendDuration <= 0) {
    state.trend = (Math.random() - 0.5) * 2;
    state.trendDuration = Math.floor(Math.random() * 30) + 10;
  }

  const trendBias = state.trend * 0.0003;
  const noise = (Math.random() - 0.5) * vol;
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
  return generateFallbackCandles(symbol, count);
}

export function getAvailableSymbols(): string[] {
  return Object.keys(NSE_SYMBOLS);
}

export function getSymbolName(symbol: string): string {
  return NSE_SYMBOLS[symbol]?.name ?? symbol;
}

export function getYahooSymbol(symbol: string): string {
  return NSE_SYMBOLS[symbol]?.yahoo ?? symbol;
}
