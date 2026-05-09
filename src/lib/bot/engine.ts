import { calculateAllIndicators } from './indicators';
import { runDetailedStrategy, isOppositeSignal } from './strategy';
import { RiskManager } from './risk-manager';
import {
  fetchLiveQuotes,
  fetchHistoricalCandles,
  generatePriceTick,
  generateHistoricalCandles,
  getAvailableSymbols,
  getSymbolName,
  NSE_SYMBOLS,
  registerDynamicSymbol,
} from './market-data';
import type { BotConfig, Trade, Signal, StockState, BotLogEntry, Candle, StockQuote, DailyStats, MarketStatus, ScanResult } from './types';

// ============================================================
// Persistent engine state (survives HMR via globalThis)
// ============================================================

interface EngineState {
  isRunning: boolean;
  config: BotConfig;
  riskManager: RiskManager;
  stocks: Map<string, StockState>;
  activeTrades: Trade[];
  closedTrades: Trade[];
  recentSignals: Signal[];
  logs: BotLogEntry[];
  latestQuotes: StockQuote[];
  scanTimer: ReturnType<typeof setInterval> | null;
  tickTimer: ReturnType<typeof setInterval> | null;
  liveDataEnabled: boolean;
  lastScanResults: ScanResult[];
  lastScanTime: number;
  /** Track which symbols are currently being initialized (prevent duplicate init) */
  initializing: Set<string>;
}

const GLOBAL_KEY = '__INTRADAY_BOT_ENGINE__' as const;

const DEFAULT_WATCHLIST = ['RELIANCE', 'SBIN', 'TATASTEEL', 'HDFCBANK', 'INFY', 'ICICIBANK', 'TCS', 'WIPRO', 'AXISBANK', 'ADANIENT'];

function getEngine(): EngineState {
  if (!(globalThis as any)[GLOBAL_KEY]) {
    (globalThis as any)[GLOBAL_KEY] = {
      isRunning: false,
      config: {
        capital: 10000,
        riskPerTrade: 1.0,
        timeframe: '5m',
        dailyLossLimit: 3.0,
        maxOpenTrades: 2,
        targetRatio: 2.0,
        squareOffTime: '15:15',
        watchlist: [...DEFAULT_WATCHLIST],
      },
      riskManager: new RiskManager({
        capital: 10000,
        riskPerTrade: 1.0,
        timeframe: '5m',
        dailyLossLimit: 3.0,
        maxOpenTrades: 2,
        targetRatio: 2.0,
        squareOffTime: '15:15',
        watchlist: [...DEFAULT_WATCHLIST],
      }),
      stocks: new Map<string, StockState>(),
      activeTrades: [],
      closedTrades: [],
      recentSignals: [],
      logs: [],
      latestQuotes: [],
      scanTimer: null,
      tickTimer: null,
      liveDataEnabled: true,
      lastScanResults: [],
      lastScanTime: 0,
      initializing: new Set<string>(),
    } satisfies EngineState;
  }
  // Ensure initializing set exists (for engines created before this field was added)
  const engine = (globalThis as any)[GLOBAL_KEY] as EngineState;
  if (!engine.initializing) {
    engine.initializing = new Set<string>();
  }
  return engine;
}

// ============================================================
// Market Status Helper
// ============================================================

function getMarketStatus(): MarketStatus {
  const now = new Date();
  // Convert to IST (UTC+5:30)
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000);
  const hours = istTime.getHours();
  const minutes = istTime.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  // Pre-market: before 9:15 AM IST
  if (totalMinutes < 9 * 60 + 15) return 'PRE_MARKET';
  // Market open: 9:15 AM - 3:30 PM IST
  if (totalMinutes <= 15 * 60 + 30) return 'OPEN';
  // After market: after 3:30 PM IST
  return 'CLOSED';
}

// ============================================================
// Helper functions
// ============================================================

function addLog(level: BotLogEntry['level'], message: string, data?: string) {
  const engine = getEngine();
  const entry: BotLogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    level, message, data, timestamp: Date.now(),
  };
  engine.logs.unshift(entry);
  if (engine.logs.length > 200) engine.logs.pop();
  console.log(`[${level}] ${message}`);
}

// ============================================================
// Initialize a SINGLE stock with LIVE historical data
// This is the core function that ensures a stock is ready for scanning
// ============================================================

async function ensureStockInitialized(symbol: string): Promise<StockState | null> {
  const engine = getEngine();

  // Already initialized
  if (engine.stocks.has(symbol)) {
    return engine.stocks.get(symbol)!;
  }

  // Unknown symbol — try to register it dynamically with .NS suffix
  if (!NSE_SYMBOLS[symbol]) {
    addLog('INFO', `📊 New symbol "${symbol}" not in known list — registering as ${symbol}.NS...`);
    const registered = registerDynamicSymbol(symbol);
    if (!registered) {
      addLog('WARN', `❌ Could not register ${symbol}. It may not exist on NSE.`);
      return null;
    }
    addLog('INFO', `✅ Registered ${symbol} as ${NSE_SYMBOLS[symbol].name} (${symbol}.NS)`);
  }

  // Already being initialized by another async call — skip
  if (engine.initializing.has(symbol)) {
    addLog('INFO', `⏳ ${symbol} is already being initialized, waiting...`);
    // Wait for initialization to complete (up to 15 seconds)
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 500));
      const state = engine.stocks.get(symbol);
      if (state) return state;
    }
    addLog('WARN', `Timeout waiting for ${symbol} initialization`);
    return null;
  }

  // Mark as initializing
  engine.initializing.add(symbol);

  try {
    const interval = engine.config.timeframe === '15m' ? '15m' : '5m';
    let candles: Candle[];

    try {
      candles = await fetchHistoricalCandles(symbol, interval, '5d');
      if (candles.length < 5) {
        addLog('WARN', `⚠️ Only ${candles.length} candles for ${symbol}, using fallback`);
        candles = generateHistoricalCandles(symbol, 60);
      } else {
        addLog('INFO', `✅ Loaded ${candles.length} live candles for ${getSymbolName(symbol)} (${symbol})`);
      }
    } catch (err) {
      candles = generateHistoricalCandles(symbol, 60);
      addLog('WARN', `⚠️ Yahoo Finance failed for ${symbol}, using simulated data: ${err}`);
    }

    const indicators = calculateAllIndicators(candles);
    const state: StockState = {
      symbol,
      candles,
      indicators,
      currentPrice: candles[candles.length - 1].close,
      lastSignal: null,
      lastSignalTimestamp: 0,
    };

    engine.stocks.set(symbol, state);
    addLog('INFO', `🎯 ${getSymbolName(symbol)} (${symbol}) is now ready for signal scanning`);
    return state;
  } finally {
    engine.initializing.delete(symbol);
  }
}

// ============================================================
// Initialize ALL stocks in the watchlist
// ============================================================

async function initializeAllStocksAsync() {
  const engine = getEngine();
  const symbolsToInit = engine.config.watchlist.filter(s => !engine.stocks.has(s) && !engine.initializing.has(s));

  if (symbolsToInit.length === 0) {
    addLog('INFO', 'All watchlist stocks already initialized');
    await refreshQuotes();
    return;
  }

  addLog('INFO', `🔄 Initializing ${symbolsToInit.length} stocks with live market data...`);

  // Initialize all stocks in parallel for speed
  const results = await Promise.allSettled(symbolsToInit.map(symbol => ensureStockInitialized(symbol)));

  const succeeded = results.filter(r => r.status === 'fulfilled' && r.value !== null).length;
  const failed = results.length - succeeded;

  if (failed > 0) {
    addLog('WARN', `⚠️ ${failed} stock(s) failed to initialize, will retry on next scan cycle`);
  }

  // Initial quote fetch
  await refreshQuotes();
  addLog('INFO', `🤖 Initialization complete! ${succeeded}/${symbolsToInit.length} stocks ready for scanning.`);
}

function initializeStocks() {
  const engine = getEngine();

  // Always check for missing stocks — never skip just because some stocks exist
  const missingStocks = engine.config.watchlist.filter(s => !engine.stocks.has(s));

  if (missingStocks.length === 0 && engine.stocks.size > 0) {
    addLog('INFO', 'All watchlist stocks already initialized, refreshing quotes...');
    refreshQuotes().catch(() => {});
    return;
  }

  if (missingStocks.length > 0) {
    addLog('INFO', `📦 Found ${missingStocks.length} uninitialized stocks: ${missingStocks.join(', ')}`);
  }

  initializeAllStocksAsync().catch(err => {
    addLog('ERROR', `Failed to initialize stocks: ${err}`);
    // Fallback: initialize with simulated data
    const engine = getEngine();
    for (const symbol of engine.config.watchlist) {
      if (!engine.stocks.has(symbol)) {
        const candles = generateHistoricalCandles(symbol, 60);
        engine.stocks.set(symbol, {
          symbol,
          candles,
          indicators: calculateAllIndicators(candles),
          currentPrice: candles[candles.length - 1].close,
          lastSignal: null,
          lastSignalTimestamp: 0,
        });
        addLog('WARN', `Initialized ${symbol} with fallback data`);
      }
    }
  });
}

// ============================================================
// Refresh live quotes
// ============================================================

async function refreshQuotes() {
  const engine = getEngine();
  try {
    const quotes = await fetchLiveQuotes(engine.config.watchlist);
    engine.latestQuotes.length = 0;
    engine.latestQuotes.push(...quotes);

    for (const quote of quotes) {
      const state = engine.stocks.get(quote.symbol);
      if (state) {
        state.currentPrice = quote.price;
      }
    }

    if (quotes.length > 0 && !engine.liveDataEnabled) {
      engine.liveDataEnabled = true;
      addLog('INFO', '📡 Live market data connection restored');
    }
  } catch (error) {
    addLog('WARN', `Live quote refresh failed: ${error}. Using last known prices.`);
    engine.liveDataEnabled = false;
    engine.latestQuotes.length = 0;
    for (const symbol of engine.config.watchlist) {
      engine.latestQuotes.push(generatePriceTick(symbol));
    }
  }
}

// ============================================================
// Price tick (runs every 8s)
// ============================================================

async function runPriceTickAsync() {
  await refreshQuotes();
}

function runPriceTick() {
  runPriceTickAsync().catch(err => {
    const engine = getEngine();
    engine.latestQuotes.length = 0;
    for (const symbol of engine.config.watchlist) {
      const quote = generatePriceTick(symbol);
      engine.latestQuotes.push(quote);
      const state = engine.stocks.get(symbol);
      if (state) state.currentPrice = quote.price;
    }
  });
}

// ============================================================
// Scan cycle (runs every 15s)
// ============================================================

async function runScanCycleAsync() {
  const engine = getEngine();
  if (!engine.isRunning) return;

  const marketStatus = getMarketStatus();
  // Only log scan start periodically (reduce log spam)
  if (engine.lastScanTime === 0 || Date.now() - engine.lastScanTime > 60000) {
    addLog('INFO', `📊 Scanning ${engine.config.watchlist.length} stocks [Market: ${marketStatus}]...`);
  }

  if (engine.riskManager.isSquareOffTime()) {
    squareOffAllTrades('MARKET_CLOSE');
    addLog('WARN', '⏰ Market closing time reached. All positions squared off.');
    return;
  }
  if (engine.riskManager.isDailyLossExceeded()) {
    addLog('WARN', '🛑 Daily loss limit exceeded! No new trades.');
    return;
  }

  // First: ensure all watchlist stocks are initialized (handles newly added stocks)
  const uninitialized = engine.config.watchlist.filter(s => !engine.stocks.has(s));
  if (uninitialized.length > 0) {
    addLog('INFO', `🔄 Initializing ${uninitialized.length} new stocks: ${uninitialized.join(', ')}`);
    await Promise.allSettled(uninitialized.map(s => ensureStockInitialized(s)));
  }

  const scanResults: ScanResult[] = [];

  for (const symbol of engine.config.watchlist) {
    const state = engine.stocks.get(symbol);
    if (!state) {
      // This shouldn't happen after the initialization above, but handle gracefully
      scanResults.push({
        symbol,
        signal: null,
        buyConditions: [],
        sellConditions: [],
        reason: 'Stock not initialized — will retry next cycle',
      });
      addLog('WARN', `⚠️ ${symbol} still not initialized, will retry next scan cycle`);
      continue;
    }

    if (!state.indicators) {
      // Recalculate indicators if missing
      state.indicators = calculateAllIndicators(state.candles);
      if (!state.indicators) {
        scanResults.push({
          symbol,
          signal: null,
          buyConditions: [],
          sellConditions: [],
          reason: 'Insufficient data for indicators',
        });
        continue;
      }
    }

    try {
      const interval = engine.config.timeframe === '15m' ? '15m' : '5m';
      const freshCandles = await fetchHistoricalCandles(symbol, interval, '1d');

      if (freshCandles.length > 25) {
        // Merge: keep older history + add new candles
        const existingCandles = state.candles;
        const lastExistingTime = existingCandles.length > 0 ? existingCandles[existingCandles.length - 1].timestamp : 0;
        const newCandles = freshCandles.filter(c => c.timestamp > lastExistingTime);

        if (newCandles.length > 0) {
          // Keep a window of up to 200 candles for indicator calculation
          const merged = [...existingCandles, ...newCandles];
          state.candles = merged.slice(-200);
        }

        state.currentPrice = freshCandles[freshCandles.length - 1].close;
      }

      state.indicators = calculateAllIndicators(state.candles);
      if (!state.indicators) {
        scanResults.push({
          symbol,
          signal: null,
          buyConditions: [],
          sellConditions: [],
          reason: 'Insufficient data for indicators',
        });
        continue;
      }

      const result = runDetailedStrategy(
        symbol,
        state.currentPrice,
        state.indicators,
        state.candles,
        engine.config.targetRatio,
        state.lastSignal?.signalType || null,
        state.lastSignalTimestamp || 0
      );

      scanResults.push(result);

      if (result.signal) {
        state.lastSignal = result.signal;
        state.lastSignalTimestamp = Date.now();
        engine.recentSignals.unshift(result.signal);
        if (engine.recentSignals.length > 50) engine.recentSignals.pop();
        addLog('SIGNAL', `🟢 ${result.signal.signalType} [${result.signal.signalStrength}] signal for ${symbol} at ₹${result.signal.entryPrice}`, result.reason);
        tryExecuteTrade(result.signal);
      }

      monitorTradesForStock(symbol, state.currentPrice);

    } catch (error) {
      const result: ScanResult = {
        symbol,
        signal: null,
        buyConditions: [],
        sellConditions: [],
        reason: `Scan error: ${error}`,
      };
      scanResults.push(result);
      addLog('ERROR', `Scan failed for ${symbol}: ${error}`);
    }
  }

  // Update last scan results
  engine.lastScanResults = scanResults;
  engine.lastScanTime = Date.now();

  // Summary log
  const signalCount = scanResults.filter(r => r.signal !== null).length;
  const notReady = scanResults.filter(r => r.reason.includes('not initialized')).length;
  if (signalCount > 0) {
    addLog('INFO', `📊 Scan complete: ${signalCount} signal(s) generated`);
  }
  if (notReady > 0) {
    addLog('INFO', `📊 ${notReady} stock(s) still loading — signals will appear once data is ready`);
  }
  // Log near-signals only every ~60s to avoid spam
  const lastNearLogTime = (globalThis as any)['__LAST_NEAR_LOG__'] || 0;
  if (Date.now() - lastNearLogTime > 55000) {
    const nearBuy = scanResults.filter(r => r.buyConditions.length >= 3 && !r.signal);
    const nearSell = scanResults.filter(r => r.sellConditions.length >= 3 && !r.signal);
    if (nearBuy.length > 0 || nearSell.length > 0) {
      const nearBuyNames = nearBuy.map(r => `${r.symbol}(${r.buyConditions.length}/6)`).join(', ');
      const nearSellNames = nearSell.map(r => `${r.symbol}(${r.sellConditions.length}/6)`).join(', ');
      if (nearBuyNames) addLog('INFO', `📈 Near BUY: ${nearBuyNames}`);
      if (nearSellNames) addLog('INFO', `📉 Near SELL: ${nearSellNames}`);
    }
    (globalThis as any)['__LAST_NEAR_LOG__'] = Date.now();
  }
}

function runScanCycle() {
  runScanCycleAsync().catch(err => {
    addLog('ERROR', `Scan cycle error: ${err}`);
  });
}

// ============================================================
// Trade execution and monitoring
// ============================================================

function tryExecuteTrade(signal: Signal) {
  const engine = getEngine();
  if (!engine.riskManager.canOpenTrade(engine.activeTrades)) { addLog('WARN', 'Max open trades reached'); return; }
  if (engine.riskManager.hasOpenTradeForStock(signal.stock, engine.activeTrades)) { addLog('WARN', `Already have open trade for ${signal.stock}`); return; }
  if (engine.riskManager.isDailyLossExceeded()) { addLog('WARN', 'Daily loss limit exceeded'); return; }

  for (const trade of engine.activeTrades) {
    if (isOppositeSignal(trade.signalType, signal.signalType)) {
      closeTrade(trade, trade.entryPrice, 'OPPOSITE_SIGNAL');
    }
  }

  const quantity = engine.riskManager.calculatePositionSize(signal.entryPrice, signal.stopLoss);
  if (quantity <= 0) { addLog('WARN', `Position size is 0 for ${signal.stock}`); return; }

  const trade: Trade = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    stock: signal.stock, signalType: signal.signalType,
    entryPrice: signal.entryPrice, stopLoss: signal.stopLoss, target: signal.target,
    quantity, status: 'OPEN', entryTime: Date.now(),
  };
  engine.activeTrades.push(trade);
  addLog('TRADE', `📈 OPENED ${trade.signalType} [${signal.signalStrength}] ${trade.quantity} ${trade.stock} @ ₹${trade.entryPrice}`);
}

function monitorTradesForStock(symbol: string, currentPrice: number) {
  const engine = getEngine();
  for (const trade of [...engine.activeTrades]) {
    if (trade.stock !== symbol) continue;
    trade.trailingStop = engine.riskManager.calculateTrailingStop(trade, currentPrice);
    if (engine.riskManager.isStopLossHit(trade, currentPrice)) { closeTrade(trade, currentPrice, 'STOP_LOSS_HIT'); continue; }
    if (engine.riskManager.isTargetHit(trade, currentPrice)) { closeTrade(trade, currentPrice, 'TARGET_HIT'); continue; }
    if (engine.riskManager.isTrailingStopHit(trade, currentPrice)) { closeTrade(trade, currentPrice, 'TRAILING_STOP'); continue; }
  }
}

function closeTrade(trade: Trade, exitPrice: number, reason: string) {
  const engine = getEngine();
  const { pnl, pnlPercent } = engine.riskManager.calculatePnL(trade, exitPrice);
  trade.status = 'CLOSED';
  trade.exitPrice = Math.round(exitPrice * 100) / 100;
  trade.pnl = pnl; trade.pnlPercent = pnlPercent;
  trade.exitTime = Date.now(); trade.exitReason = reason;
  const idx = engine.activeTrades.indexOf(trade);
  if (idx >= 0) engine.activeTrades.splice(idx, 1);
  engine.closedTrades.unshift(trade);
  if (engine.closedTrades.length > 100) engine.closedTrades.pop();
  engine.riskManager.recordTradeResult(pnl);
  // Reset lastSignal for this stock so it can generate new signals
  const stockState = engine.stocks.get(trade.stock);
  if (stockState) {
    stockState.lastSignal = null;
    stockState.lastSignalTimestamp = 0;
  }
  const emoji = pnl >= 0 ? '💰' : '💸';
  addLog('TRADE', `${emoji} CLOSED ${trade.signalType} ${trade.stock} @ ₹${exitPrice} | P&L: ₹${pnl} (${pnlPercent}%) | Reason: ${reason}`);
}

function squareOffAllTrades(reason: string) {
  const engine = getEngine();
  for (const trade of [...engine.activeTrades]) {
    const state = engine.stocks.get(trade.stock);
    closeTrade(trade, state?.currentPrice || trade.entryPrice, reason);
  }
}

// ============================================================
// Public API
// ============================================================

export function startBot(): boolean {
  const engine = getEngine();
  if (engine.isRunning) return false;
  engine.isRunning = true;
  initializeStocks();
  engine.tickTimer = setInterval(runPriceTick, 8000);  // 8s tick interval
  engine.scanTimer = setInterval(runScanCycle, 15000); // 15s scan interval
  runPriceTick();
  setTimeout(runScanCycle, 5000);
  addLog('INFO', '🤖 Bot started! Fetching live NSE data from Yahoo Finance...');
  return true;
}

export function stopBot(): boolean {
  const engine = getEngine();
  if (!engine.isRunning) return false;
  engine.isRunning = false;
  if (engine.scanTimer) clearInterval(engine.scanTimer);
  if (engine.tickTimer) clearInterval(engine.tickTimer);
  engine.scanTimer = null; engine.tickTimer = null;
  squareOffAllTrades('BOT_STOPPED');
  addLog('INFO', '🛑 Bot stopped. All positions closed.');
  return true;
}

export function getBotState() {
  const engine = getEngine();

  // Only show stocks that are in the CURRENT watchlist (not all ever-added stocks)
  const watchlistSet = new Set(engine.config.watchlist);
  const stockQuotes = Array.from(engine.stocks.entries())
    .filter(([symbol]) => watchlistSet.has(symbol))
    .map(([symbol, s]) => {
      const lastSignal = engine.recentSignals.find(sig => sig.stock === symbol);
      return {
        symbol,
        price: s.currentPrice,
        indicators: s.indicators,
        recentCloses: s.candles.slice(-20).map(c => c.close),
        signalType: lastSignal?.signalType as ('BUY' | 'SELL' | undefined),
        signalStrength: lastSignal?.signalStrength as (import('./types').SignalStrength | undefined),
      };
    });

  // Enrich signals with strength alias (for frontend compatibility)
  const recentSignals = engine.recentSignals.slice(0, 20).map(signal => ({
    ...signal,
    strength: signal.signalStrength,
    conditionsPassed: signal.conditionsPassed || [],
    conditionsFailed: signal.conditionsFailed || [],
  }));

  return {
    isRunning: engine.isRunning,
    config: engine.config,
    activeTrades: [...engine.activeTrades],
    recentSignals,
    dailyStats: engine.riskManager.getDailyStats(),
    stockQuotes,
    quotes: [...engine.latestQuotes],
    closedTrades: engine.closedTrades.slice(0, 50),
    logs: engine.logs.slice(0, 50),
    isConnected: true,
    liveDataEnabled: engine.liveDataEnabled,
    marketStatus: getMarketStatus(),
    scanResults: engine.lastScanResults,
    lastScanTime: engine.lastScanTime || 0,
    scanCycleSeconds: 15,
  };
}

export function updateBotConfig(newConfig: Partial<BotConfig>) {
  const engine = getEngine();
  engine.config = { ...engine.config, ...newConfig };
  engine.riskManager.updateConfig(engine.config);
  addLog('INFO', 'Configuration updated');

  if (newConfig.watchlist) {
    const newWatchlistSet = new Set(newConfig.watchlist);

    // Log the watchlist change
    const oldSet = new Set(engine.stocks.keys());
    const addedSymbols = newConfig.watchlist.filter(s => !oldSet.has(s));
    const removedSymbols = [...oldSet].filter(s => !newWatchlistSet.has(s));

    if (addedSymbols.length > 0) {
      addLog('INFO', `📊 Adding ${addedSymbols.length} new stock(s): ${addedSymbols.join(', ')}`);
      // Immediately initialize new stocks (don't wait for scan cycle)
      if (engine.isRunning) {
        Promise.allSettled(addedSymbols.map(symbol => ensureStockInitialized(symbol)))
          .then(() => {
            addLog('INFO', `✅ New stocks initialized — signals will appear in next scan cycle`);
            // Trigger an immediate scan after initialization
            setTimeout(runScanCycle, 2000);
          })
          .catch(() => {
            addLog('WARN', `⚠️ Some new stocks failed to initialize, will retry on scan cycle`);
          });
      }
    }

    // Remove stocks that are no longer in the watchlist
    for (const symbol of removedSymbols) {
      // Don't remove if there's an active trade for this stock
      const hasActiveTrade = engine.activeTrades.some(t => t.stock === symbol);
      if (!hasActiveTrade) {
        engine.stocks.delete(symbol);
        addLog('INFO', `Removed ${symbol} from scan list`);
      }
    }

    // Filter recentSignals to only include watchlist stocks
    engine.recentSignals = engine.recentSignals.filter(s => newWatchlistSet.has(s.stock));
    // Filter scanResults to only include watchlist stocks
    engine.lastScanResults = engine.lastScanResults.filter(r => newWatchlistSet.has(r.symbol));
  }
}

export function closeTradeById(tradeId: string) {
  const engine = getEngine();
  const trade = engine.activeTrades.find(t => t.id === tradeId);
  if (trade) {
    const state = engine.stocks.get(trade.stock);
    closeTrade(trade, state?.currentPrice || trade.entryPrice, 'MANUAL_CLOSE');
  }
}

export function getSymbols() {
  return getAvailableSymbols();
}

export function resetDailyStats() {
  const engine = getEngine();
  engine.riskManager.resetDaily();
  addLog('INFO', 'Daily stats reset');
}

export function isLiveDataEnabled() {
  return getEngine().liveDataEnabled;
}

export function resetEngine() {
  const engine = getEngine();
  // Stop the bot first
  if (engine.isRunning) {
    if (engine.scanTimer) clearInterval(engine.scanTimer);
    if (engine.tickTimer) clearInterval(engine.tickTimer);
    squareOffAllTrades('ENGINE_RESET');
  }
  // Clear all state
  engine.isRunning = false;
  engine.stocks.clear();
  engine.activeTrades = [];
  engine.closedTrades = [];
  engine.recentSignals = [];
  engine.logs = [];
  engine.latestQuotes = [];
  engine.scanTimer = null;
  engine.tickTimer = null;
  engine.lastScanResults = [];
  engine.lastScanTime = 0;
  engine.liveDataEnabled = true;
  engine.initializing.clear();
  engine.config = {
    capital: 10000,
    riskPerTrade: 1.0,
    timeframe: '5m',
    dailyLossLimit: 3.0,
    maxOpenTrades: 2,
    targetRatio: 2.0,
    squareOffTime: '15:15',
    watchlist: [...DEFAULT_WATCHLIST],
  };
  engine.riskManager = new RiskManager(engine.config);
  addLog('INFO', '🔄 Engine reset complete. Ready for fresh start.');
}
