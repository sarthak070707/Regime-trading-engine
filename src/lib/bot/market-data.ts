import type { Candle, StockQuote } from './types';

// ============================================================
// NSE Stock Symbol Mapping (Yahoo Finance uses .NS suffix)
// 30+ popular NSE stocks covering various sectors
// ============================================================

export const NSE_SYMBOLS: Record<string, { yahoo: string; name: string; basePrice: number; sector: string }> = {
  // === Blue Chip / Large Cap ===
  RELIANCE:      { yahoo: 'RELIANCE.NS',      name: 'Reliance Industries',      basePrice: 1435,  sector: 'Energy' },
  HDFCBANK:      { yahoo: 'HDFCBANK.NS',      name: 'HDFC Bank',                basePrice: 1642,  sector: 'Banking' },
  ICICIBANK:     { yahoo: 'ICICIBANK.NS',      name: 'ICICI Bank',               basePrice: 1245,  sector: 'Banking' },
  INFY:          { yahoo: 'INFY.NS',           name: 'Infosys',                  basePrice: 1585,  sector: 'IT' },
  TCS:           { yahoo: 'TCS.NS',            name: 'Tata Consultancy',         basePrice: 3540,  sector: 'IT' },
  SBIN:          { yahoo: 'SBIN.NS',           name: 'State Bank of India',      basePrice: 1019,  sector: 'Banking' },
  KOTAKBANK:     { yahoo: 'KOTAKBANK.NS',      name: 'Kotak Mahindra Bank',      basePrice: 1780,  sector: 'Banking' },
  AXISBANK:      { yahoo: 'AXISBANK.NS',       name: 'Axis Bank',                basePrice: 1125,  sector: 'Banking' },
  BAJFINANCE:    { yahoo: 'BAJFINANCE.NS',      name: 'Bajaj Finance',            basePrice: 7120,  sector: 'Finance' },
  MARUTI:        { yahoo: 'MARUTI.NS',         name: 'Maruti Suzuki',            basePrice: 12450, sector: 'Auto' },
  // === IT & Technology ===
  WIPRO:         { yahoo: 'WIPRO.NS',          name: 'Wipro',                    basePrice: 482,   sector: 'IT' },
  HCLTECH:       { yahoo: 'HCLTECH.NS',        name: 'HCL Technologies',         basePrice: 1645,  sector: 'IT' },
  TECHM:         { yahoo: 'TECHM.NS',          name: 'Tech Mahindra',            basePrice: 1520,  sector: 'IT' },
  LT:            { yahoo: 'LT.NS',             name: 'Larsen & Toubro',          basePrice: 3420,  sector: 'Infrastructure' },
  // === Energy & Power ===
  ADANIENT:      { yahoo: 'ADANIENT.NS',        name: 'Adani Enterprises',        basePrice: 2915,  sector: 'Energy' },
  ONGC:          { yahoo: 'ONGC.NS',           name: 'Oil & Natural Gas Corp',   basePrice: 268,   sector: 'Energy' },
  NTPC:          { yahoo: 'NTPC.NS',           name: 'NTPC Ltd',                 basePrice: 375,   sector: 'Power' },
  POWERGRID:     { yahoo: 'POWERGRID.NS',      name: 'Power Grid Corp',          basePrice: 315,   sector: 'Power' },
  RPOWER:        { yahoo: 'RPOWER.NS',          name: 'Reliance Power',           basePrice: 58,    sector: 'Power' },
  // === Metals & Mining ===
  TATASTEEL:     { yahoo: 'TATASTEEL.NS',       name: 'Tata Steel',               basePrice: 152,   sector: 'Metals' },
  HINDALCO:      { yahoo: 'HINDALCO.NS',        name: 'Hindalco Industries',      basePrice: 620,   sector: 'Metals' },
  NMDC:          { yahoo: 'NMDC.NS',           name: 'NMDC Ltd',                 basePrice: 74,    sector: 'Mining' },
  // === Pharma & Healthcare ===
  SUNPHARMA:     { yahoo: 'SUNPHARMA.NS',       name: 'Sun Pharma',               basePrice: 1780,  sector: 'Pharma' },
  DRREDDY:       { yahoo: 'DRREDDY.NS',        name: "Dr Reddy's Labs",          basePrice: 6320,  sector: 'Pharma' },
  CIPLA:         { yahoo: 'CIPLA.NS',          name: 'Cipla Ltd',                basePrice: 1480,  sector: 'Pharma' },
  // === FMCG & Consumer ===
  ITC:           { yahoo: 'ITC.NS',            name: 'ITC Ltd',                  basePrice: 445,   sector: 'FMCG' },
  HINDUNILVR:    { yahoo: 'HINDUNILVR.NS',     name: 'Hindustan Unilever',       basePrice: 2380,  sector: 'FMCG' },
  TITAN:         { yahoo: 'TITAN.NS',          name: 'Titan Company',            basePrice: 3380,  sector: 'Consumer' },
  // === Banking & Finance (Mid/Small) ===
  BANKBARODA:    { yahoo: 'BANKBARODA.NS',      name: 'Bank of Baroda',           basePrice: 258,   sector: 'Banking' },
  PNB:           { yahoo: 'PNB.NS',            name: 'Punjab National Bank',     basePrice: 132,   sector: 'Banking' },
  IDFCFIRSTB:    { yahoo: 'IDFCFIRSTB.NS',      name: 'IDFC First Bank',          basePrice: 78,    sector: 'Banking' },
  YESBANK:       { yahoo: 'YESBANK.NS',         name: 'Yes Bank',                 basePrice: 22,    sector: 'Banking' },
  // === High Beta / Momentum ===
  SUZLON:        { yahoo: 'SUZLON.NS',          name: 'Suzlon Energy',            basePrice: 42,    sector: 'Energy' },
  IFCI:          { yahoo: 'IFCI.NS',           name: 'IFCI Ltd',                 basePrice: 68,    sector: 'Finance' },
  // === Additional Popular NSE Stocks ===
  ASHOKLEY:      { yahoo: 'ASHOKLEY.NS',        name: 'Ashok Leyland',            basePrice: 168,   sector: 'Auto' },
  BHARTIARTL:    { yahoo: 'BHARTIARTL.NS',       name: 'Bharti Airtel',            basePrice: 1830,  sector: 'Telecom' },
  TATAMOTORS:    { yahoo: 'TATAMOTORS.NS',       name: 'Tata Motors',              basePrice: 980,   sector: 'Auto' },
  DIVISLAB:      { yahoo: 'DIVISLAB.NS',        name: "Divi's Lab",               basePrice: 5420,  sector: 'Pharma' },
  SBILIFE:       { yahoo: 'SBILIFE.NS',         name: 'SBI Life Insurance',       basePrice: 1780,  sector: 'Insurance' },
  HDFCLIFE:      { yahoo: 'HDFCLIFE.NS',        name: 'HDFC Life',                basePrice: 680,   sector: 'Insurance' },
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
const CACHE_TTL = 5_000; // 5 seconds for quotes (reduced from 10s)
const CANDLE_CACHE_TTL = 30_000; // 30 seconds for candles

let lastApiCallTime = 0;
const MIN_API_INTERVAL = 1000; // Min 1s between API calls (reduced from 1.5s)

// Retry configuration
const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000]; // Exponential backoff

async function rateLimitedFetch(url: string, retries: number = MAX_RETRIES): Promise<Response> {
  const now = Date.now();
  const timeSinceLastCall = now - lastApiCallTime;
  if (timeSinceLastCall < MIN_API_INTERVAL) {
    await new Promise(r => setTimeout(r, MIN_API_INTERVAL - timeSinceLastCall));
  }
  lastApiCallTime = Date.now();

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, { headers: YF_HEADERS, signal: AbortSignal.timeout(10000) });
      if (response.status === 429 || response.status >= 500) {
        // Rate limited or server error - retry with backoff
        if (attempt < retries) {
          const delay = RETRY_DELAYS[attempt] ?? 4000;
          console.warn(`[market-data] API returned ${response.status}, retrying in ${delay}ms (attempt ${attempt + 1}/${retries})`);
          await new Promise(r => setTimeout(r, delay));
          continue;
        }
      }
      return response;
    } catch (error) {
      if (attempt < retries) {
        const delay = RETRY_DELAYS[attempt] ?? 4000;
        console.warn(`[market-data] Fetch error, retrying in ${delay}ms (attempt ${attempt + 1}/${retries}): ${error}`);
        await new Promise(r => setTimeout(r, delay));
        continue;
      }
      throw error;
    }
  }

  // Should not reach here, but just in case
  throw new Error('Max retries exceeded');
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
// Batch fetch quotes using Yahoo Finance v7 spark API
// Reduces API calls by fetching multiple symbols at once
// ============================================================

export async function fetchBatchQuotes(symbols: string[]): Promise<StockQuote[]> {
  const results: StockQuote[] = [];
  const now = Date.now();

  // Separate cached vs uncached
  const uncachedSymbols: string[] = [];
  for (const symbol of symbols) {
    const mapping = NSE_SYMBOLS[symbol];
    if (!mapping) continue;

    const cached = quoteCache.get(symbol);
    if (cached && now - cached.timestamp < CACHE_TTL) {
      results.push(cached.data);
    } else {
      uncachedSymbols.push(symbol);
    }
  }

  if (uncachedSymbols.length === 0) return results;

  // Try batch fetch using v7 spark API for uncached symbols
  try {
    const yahooSymbols = uncachedSymbols
      .map(s => NSE_SYMBOLS[s]?.yahoo)
      .filter(Boolean);

    if (yahooSymbols.length > 0) {
      const sparkUrl = `${YF_BASE}/v7/finance/spark?symbols=${yahooSymbols.join(',')}&range=1d&interval=5m`;
      const res = await rateLimitedFetch(sparkUrl);

      if (res.ok) {
        const data = await res.json();
        const sparkResults = data?.spark?.result;

        if (sparkResults && Array.isArray(sparkResults)) {
          for (const item of sparkResults) {
            const yahooSymbol = item?.symbol as string;
            const response = item?.response?.[0];
            if (!response) continue;

            // Find matching NSE symbol
            const nseSymbol = uncachedSymbols.find(
              s => NSE_SYMBOLS[s]?.yahoo === yahooSymbol
            );
            if (!nseSymbol) continue;

            const meta = response.meta;
            if (!meta) continue;

            const quote: StockQuote = {
              symbol: nseSymbol,
              price: meta.regularMarketPrice ?? 0,
              change: (meta.regularMarketPrice ?? 0) - (meta.previousClose ?? 0),
              changePercent: meta.previousClose
                ? ((meta.regularMarketPrice - meta.previousClose) / meta.previousClose) * 100
                : 0,
              volume: meta.regularMarketVolume ?? 0,
              high: meta.regularMarketDayHigh ?? 0,
              low: meta.regularMarketDayLow ?? 0,
              open: meta.chartPreviousClose ?? meta.regularMarketPrice ?? 0,
            };

            quoteCache.set(nseSymbol, { data: quote, timestamp: Date.now() });
            results.push(quote);
          }

          // Fill in any symbols that weren't in the spark response
          const fetchedSymbols = new Set(results.map(q => q.symbol));
          for (const symbol of uncachedSymbols) {
            if (!fetchedSymbols.has(symbol)) {
              // Fall back to individual fetch for missing symbols
              const fallbackQuote = await fetchLiveQuote(symbol);
              if (fallbackQuote) results.push(fallbackQuote);
            }
          }

          return results;
        }
      }
    }
  } catch (error) {
    console.warn(`[market-data] Batch fetch failed, falling back to individual: ${error}`);
  }

  // Fallback: fetch individually
  for (const symbol of uncachedSymbols) {
    const quote = await fetchLiveQuote(symbol);
    if (quote) results.push(quote);
  }

  return results;
}

// ============================================================
// Fetch quotes for multiple stocks (sequential fallback)
// ============================================================

export async function fetchLiveQuotes(symbols: string[]): Promise<StockQuote[]> {
  // Use batch API first
  return fetchBatchQuotes(symbols);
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

export function getSymbolSector(symbol: string): string {
  return NSE_SYMBOLS[symbol]?.sector ?? 'Unknown';
}

export function getYahooSymbol(symbol: string): string {
  return NSE_SYMBOLS[symbol]?.yahoo ?? symbol;
}

// ============================================================
// Register a dynamic/custom symbol at runtime
// Called when user adds a stock not in the predefined list
// ============================================================

export function registerDynamicSymbol(symbol: string): boolean {
  if (NSE_SYMBOLS[symbol]) return true; // Already registered

  // Auto-register with .NS suffix (Yahoo Finance NSE convention)
  const yahooSymbol = `${symbol}.NS`;
  NSE_SYMBOLS[symbol] = {
    yahoo: yahooSymbol,
    name: symbol, // Will be updated when we get data from Yahoo
    basePrice: 100, // Placeholder, will be updated with real data
    sector: 'Custom',
  };

  console.log(`[market-data] Dynamically registered ${symbol} as ${yahooSymbol}`);
  return true;
}

// ============================================================
// Clear candle cache for a specific symbol
// Called when watchlist changes to force fresh data fetch
// ============================================================

export function clearCandleCache(symbol: string) {
  // Clear all candle cache entries for this symbol
  const keysToDelete: string[] = [];
  for (const key of candleCache.keys()) {
    if (key.startsWith(symbol)) {
      keysToDelete.push(key);
    }
  }
  for (const key of keysToDelete) {
    candleCache.delete(key);
  }
  // Also clear quote cache
  quoteCache.delete(symbol);
  console.log(`[market-data] Cleared cache for ${symbol} (${keysToDelete.length} candle entries)`);
}
