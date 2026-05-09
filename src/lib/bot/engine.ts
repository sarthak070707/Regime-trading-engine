// ============================================================
// MAIN ENGINE — Orchestrator
// ============================================================
// This is the main orchestrator that ties together:
//   - RegimeEngine  (market quality assessment)
//   - SignalEngine   (signal generation)
//   - RiskEngine     (position sizing, risk management)
//   - ExecutionEngine (trade execution + rejection logging)
//   - MarketData     (Yahoo Finance data fetching)
//   - Indicators     (technical indicator calculations)
//
// Pipeline: Market Data → Indicators → Regime → Signal → Execute
//
// The engine uses globalThis persistence to survive HMR.
// ============================================================

import { calculateAllIndicators } from './indicators/index';
import { evaluateRegime, isSessionTradable, getMarketSession, calculateOpeningRange } from './engine/regimeEngine';
import { generateSignal, checkExitConditions, isOppositeSignal, checkBuyConditions, checkSellConditions } from './engine/signalEngine';
import { RiskEngine } from './engine/riskEngine';
import { ExecutionEngine } from './engine/executionEngine';
import {
  fetchLiveQuotes,
  fetchHistoricalCandles,
  generatePriceTick,
  generateHistoricalCandles,
  getAvailableSymbols,
  getSymbolName,
  NSE_SYMBOLS,
  registerDynamicSymbol,
  clearCandleCache,
} from './market-data';
import type { BotConfig, Trade, Signal, StockState, BotLogEntry, Candle, StockQuote, DailyStats, MarketStatus, ScanResult, ExitSignal, SignalType, TradeRejection } from './types';

// ============================================================
// Persistent engine state (survives HMR via globalThis)
// ============================================================

interface EngineState {
  isRunning: boolean;
  config: BotConfig;
  riskEngine: RiskEngine;
  executionEngine: ExecutionEngine;
  stocks: Map<string, StockState>;
  activeTrades: Trade[];
  closedTrades: Trade[];
  recentSignals: Signal[];
  recentExitSignals: ExitSignal[];
  logs: BotLogEntry[];
  latestQuotes: StockQuote[];
  scanTimer: ReturnType<typeof setInterval> | null;
  tickTimer: ReturnType<typeof setInterval> | null;
  liveDataEnabled: boolean;
  lastScanResults: ScanResult[];
  lastScanTime: number;
  /** Track which symbols are currently being initialized */
  initializing: Set<string>;
}

const GLOBAL_KEY = '__INTRADAY_BOT_ENGINE_V5__' as const;

// Clean up old engines from previous versions
function cleanupOldEngines() {
  const oldKeys = ['__INTRADAY_BOT_ENGINE_V2__', '__INTRADAY_BOT_ENGINE_V3__', '__INTRADAY_BOT_ENGINE_V4__'];
  for (const key of oldKeys) {
    const oldEngine = (globalThis as any)[key];
    if (oldEngine) {
      if (oldEngine.isRunning) {
        if (oldEngine.scanTimer) clearInterval(oldEngine.scanTimer);
        if (oldEngine.tickTimer) clearInterval(oldEngine.tickTimer);
        oldEngine.isRunning = false;
      }
      delete (globalThis as any)[key];
      console.log(`[engine] Cleaned up old engine: ${key}`);
    }
  }
}

const DEFAULT_WATCHLIST = ['RELIANCE', 'SBIN', 'TATASTEEL', 'HDFCBANK', 'INFY', 'ICICIBANK', 'TCS', 'WIPRO', 'AXISBANK', 'ADANIENT'];

function getDefaultConfig(): BotConfig {
  return {
    capital: 10000,
    riskPerTrade: 1.0,
    timeframe: '5m',
    dailyLossLimit: 3.0,
    maxOpenTrades: 5,
    targetRatio: 2.0,
    squareOffTime: '15:15',
    watchlist: [...DEFAULT_WATCHLIST],
  };
}

function getEngine(): EngineState {
  cleanupOldEngines();

  if (!(globalThis as any)[GLOBAL_KEY]) {
    const config = getDefaultConfig();
    const riskEngine = new RiskEngine(config);
    const executionEngine = new ExecutionEngine(config, riskEngine);

    (globalThis as any)[GLOBAL_KEY] = {
      isRunning: false,
      config,
      riskEngine,
      executionEngine,
      stocks: new Map<string, StockState>(),
      activeTrades: [],
      closedTrades: [],
      recentSignals: [],
      recentExitSignals: [],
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

  // Ensure new fields exist and class instances are valid
  // (class instances don't survive HMR — always recreate them)
  const engine = (globalThis as any)[GLOBAL_KEY] as EngineState;
  if (!engine.initializing) engine.initializing = new Set<string>();
  if (!engine.recentExitSignals) engine.recentExitSignals = [];

  // Always recreate class instances (they lose prototype through globalThis/HMR)
  const config = engine.config || getDefaultConfig();
  if (!(engine.riskEngine instanceof RiskEngine)) {
    engine.riskEngine = new RiskEngine(config);
  } else {
    engine.riskEngine.updateConfig(config);
  }
  if (!(engine.executionEngine instanceof ExecutionEngine)) {
    engine.executionEngine = new ExecutionEngine(config, engine.riskEngine);
  } else {
    engine.executionEngine.updateConfig(config);
  }
  // Migrate: if maxOpenTrades is still 2, bump it to 5
  if (engine.config.maxOpenTrades <= 2) engine.config.maxOpenTrades = 5;
  return engine;
}

// ============================================================
// Market Status Helper
// ============================================================

function getMarketStatus(): MarketStatus {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000);
  const totalMinutes = istTime.getHours() * 60 + istTime.getMinutes();

  if (totalMinutes < 9 * 60 + 15) return 'PRE_MARKET';
  if (totalMinutes <= 15 * 60 + 30) return 'OPEN';
  return 'CLOSED';
}

/** Get today's date string in YYYY-MM-DD format (IST) */
function getTodayIST(): string {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000);
  return ist.toISOString().slice(0, 10);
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
    addLog('INFO', `✅ Registered ${symbol} as ${(NSE_SYMBOLS as Record<string, { yahoo: string; name: string; basePrice: number; sector: string }>)[symbol]?.name ?? symbol} (${symbol}.NS)`);
  }

  // Already being initialized by another async call — skip
  if (engine.initializing.has(symbol)) {
    addLog('INFO', `⏳ ${symbol} is already being initialized, waiting...`);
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
    const openingRange = calculateOpeningRange(candles);

    const state: StockState = {
      symbol,
      candles,
      indicators,
      currentPrice: candles[candles.length - 1].close,
      lastSignal: null,
      lastSignalTimestamp: 0,
      openingRange,
      tradingDate: getTodayIST(),
    };

    engine.stocks.set(symbol, state);
    addLog('INFO', `🎯 ${getSymbolName(symbol)} (${symbol}) is now ready for regime-filtered scanning`);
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

  const results = await Promise.allSettled(symbolsToInit.map(symbol => ensureStockInitialized(symbol)));

  const succeeded = results.filter(r => r.status === 'fulfilled' && r.value !== null).length;
  const failed = results.length - succeeded;

  if (failed > 0) {
    addLog('WARN', `⚠️ ${failed} stock(s) failed to initialize, will retry on next scan cycle`);
  }

  await refreshQuotes();
  addLog('INFO', `🤖 Initialization complete! ${succeeded}/${symbolsToInit.length} stocks ready for regime-filtered scanning.`);
}

function initializeStocks() {
  const engine = getEngine();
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
    const engine = getEngine();
    for (const symbol of engine.config.watchlist) {
      if (!engine.stocks.has(symbol)) {
        const candles = generateHistoricalCandles(symbol, 60);
        const indicators = calculateAllIndicators(candles);
        engine.stocks.set(symbol, {
          symbol,
          candles,
          indicators,
          currentPrice: candles[candles.length - 1].close,
          lastSignal: null,
          lastSignalTimestamp: 0,
          openingRange: null,
          tradingDate: getTodayIST(),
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
// Update opening range for a stock (called each scan cycle)
// ============================================================

function updateOpeningRange(state: StockState) {
  const today = getTodayIST();

  // Reset opening range if it's a new day
  if (state.tradingDate !== today) {
    state.openingRange = null;
    state.tradingDate = today;
  }

  // Calculate/update opening range from candles
  const newRange = calculateOpeningRange(state.candles);
  if (newRange) {
    if (!state.openingRange || !state.openingRange.ready) {
      state.openingRange = newRange;
      if (newRange.ready) {
        addLog('INFO', `📏 ${state.symbol} Opening Range: ₹${newRange.low.toFixed(2)} - ₹${newRange.high.toFixed(2)} (range: ₹${newRange.range.toFixed(2)})`);
      }
    }
  }
}

// ============================================================
// Scan cycle (runs every 15s)
// ============================================================
// Pipeline: Market Data → Indicators → Regime → Signal → Execute
// ============================================================

async function runScanCycleAsync() {
  const engine = getEngine();
  if (!engine.isRunning) return;

  const marketStatus = getMarketStatus();
  const session = getMarketSession();

  if (engine.lastScanTime === 0 || Date.now() - engine.lastScanTime > 60000) {
    addLog('INFO', `📊 Scanning ${engine.config.watchlist.length} stocks [Market: ${marketStatus}, Session: ${session}]...`);
  }

  if (engine.riskEngine.isSquareOffTime()) {
    squareOffAllTrades('MARKET_CLOSE');
    addLog('WARN', '⏰ Market closing time reached. All positions squared off.');
    return;
  }
  if (engine.riskEngine.isDailyLossExceeded()) {
    addLog('WARN', '🛑 Daily loss limit exceeded! No new trades.');
    return;
  }

  // Check lunch session
  if (session === 'LUNCH') {
    if (engine.lastScanTime === 0 || Date.now() - engine.lastScanTime > 60000) {
      addLog('INFO', `🍽️ Lunch session (12:00-13:30 IST) — no new trades. Monitoring existing positions.`);
    }
  }

  // Ensure all watchlist stocks are initialized
  const uninitialized = engine.config.watchlist.filter(s => !engine.stocks.has(s));
  if (uninitialized.length > 0) {
    addLog('INFO', `🔄 Initializing ${uninitialized.length} new stocks: ${uninitialized.join(', ')}`);
    await Promise.allSettled(uninitialized.map(s => ensureStockInitialized(s)));
  }

  const scanResults: ScanResult[] = [];
  let newSignalCount = 0;
  let newTradeCount = 0;
  let exitSignalCount = 0;

  for (const symbol of engine.config.watchlist) {
    const state = engine.stocks.get(symbol);
    if (!state) {
      scanResults.push({
        symbol,
        signal: null,
        exitSignal: null,
        buyConditions: [],
        sellConditions: [],
        reason: 'Stock not initialized — will retry next cycle',
      });
      continue;
    }

    if (!state.indicators) {
      state.indicators = calculateAllIndicators(state.candles);
      if (!state.indicators) {
        scanResults.push({
          symbol,
          signal: null,
          exitSignal: null,
          buyConditions: [],
          sellConditions: [],
          reason: 'Insufficient data for indicators',
        });
        continue;
      }
    }

    try {
      // Fetch fresh candles
      const interval = engine.config.timeframe === '15m' ? '15m' : '5m';
      const freshCandles = await fetchHistoricalCandles(symbol, interval, '1d');

      if (freshCandles.length > 25) {
        const existingCandles = state.candles;
        const lastExistingTime = existingCandles.length > 0 ? existingCandles[existingCandles.length - 1].timestamp : 0;
        const newCandles = freshCandles.filter(c => c.timestamp > lastExistingTime);

        if (newCandles.length > 0) {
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
          exitSignal: null,
          buyConditions: [],
          sellConditions: [],
          reason: 'Insufficient data for indicators',
        });
        continue;
      }

      // Update opening range
      updateOpeningRange(state);

      // ============================================================
      // PIPELINE: Indicators → Regime → Signal → Trade
      // ============================================================

      // Step 1: Quick condition check to determine intended direction
      // (we need to know the direction before evaluating regime)
      const buyResult = checkBuyConditions(state.currentPrice, state.indicators, 'signal');
      const sellResult = checkSellConditions(state.currentPrice, state.indicators, 'signal');
      const intendedDirection: 'BUY' | 'SELL' = buyResult.conditionsMet >= sellResult.conditionsMet ? 'BUY' : 'SELL';

      // Step 2: REGIME ENGINE — Authoritative market quality check
      const regimeInfo = evaluateRegime(
        state.indicators,
        state.candles,
        state.currentPrice,
        intendedDirection,
        state.openingRange
      );

      // Step 3: SIGNAL ENGINE — Generate signal (respects regime)
      const result = generateSignal(
        symbol,
        state.currentPrice,
        state.indicators,
        state.candles,
        regimeInfo,
        engine.config.targetRatio,
        state.lastSignal?.signalType || null
      );

      // ===== CHECK EXIT CONDITIONS FOR ACTIVE TRADES =====
      let exitSignal: ExitSignal | null = null;
      const activeTradeForSymbol = engine.activeTrades.find(t => t.stock === symbol);
      if (activeTradeForSymbol) {
        exitSignal = checkExitConditions(
          activeTradeForSymbol,
          state.currentPrice,
          state.indicators,
          state.candles
        );

        if (exitSignal) {
          engine.recentExitSignals.unshift(exitSignal);
          if (engine.recentExitSignals.length > 30) engine.recentExitSignals.pop();
          exitSignalCount++;

          // Auto-close IMMEDIATE urgency trades
          if (exitSignal.urgency === 'IMMEDIATE') {
            const closedTrade = engine.executionEngine.closeTrade(activeTradeForSymbol, state.currentPrice, exitSignal.exitReason, addLog);
            const idx = engine.activeTrades.indexOf(activeTradeForSymbol);
            if (idx >= 0) engine.activeTrades.splice(idx, 1);
            engine.closedTrades.unshift(closedTrade);
            if (engine.closedTrades.length > 100) engine.closedTrades.pop();
            addLog('TRADE', `🚨 AUTO-EXIT ${activeTradeForSymbol.signalType} ${activeTradeForSymbol.stock} | Reason: ${exitSignal.exitReason} | P&L: ₹${exitSignal.pnl}`);
          }
        }

        // Position monitoring (SL/target/trailing stop)
        const closeReason = engine.executionEngine.monitorTrade(activeTradeForSymbol, state.currentPrice);
        if (closeReason) {
          const closedTrade = engine.executionEngine.closeTrade(activeTradeForSymbol, state.currentPrice, closeReason, addLog);
          const idx = engine.activeTrades.indexOf(activeTradeForSymbol);
          if (idx >= 0) engine.activeTrades.splice(idx, 1);
          engine.closedTrades.unshift(closedTrade);
          if (engine.closedTrades.length > 100) engine.closedTrades.pop();
        }
      }

      scanResults.push({
        ...result,
        exitSignal,
      });

      // Update the stock's current signal
      if (result.signal) {
        state.lastSignal = result.signal;
        state.lastSignalTimestamp = Date.now();

        // Add to recent signals (keep last 50)
        engine.recentSignals.unshift(result.signal);
        if (engine.recentSignals.length > 50) engine.recentSignals.pop();
        newSignalCount++;

        // Step 4: EXECUTION ENGINE — Try to execute trade
        const signalType = result.signal.signalType;
        const isTradeableSignal = signalType === 'BUY' || signalType === 'SELL';
        const sessionOk = isSessionTradable();

        if (result.signal.shouldOpenTrade && isTradeableSignal && sessionOk && !activeTradeForSymbol) {
          const trade = engine.executionEngine.tryExecuteTrade(result.signal, engine.activeTrades, addLog);
          if (trade) {
            engine.activeTrades.push(trade);
            newTradeCount++;
          }
        }
      }

    } catch (error) {
      const result: ScanResult = {
        symbol,
        signal: null,
        exitSignal: null,
        buyConditions: [],
        sellConditions: [],
        reason: `Scan error: ${error}`,
      };
      scanResults.push(result);
      addLog('ERROR', `Scan failed for ${symbol}: ${error}`);
    }
  }

  // Also monitor trades for stocks NOT in the current watchlist
  const watchlistSet = new Set(engine.config.watchlist);
  for (const trade of [...engine.activeTrades]) {
    if (!watchlistSet.has(trade.stock)) {
      const state = engine.stocks.get(trade.stock);
      if (state) {
        const closeReason = engine.executionEngine.monitorTrade(trade, state.currentPrice);
        if (closeReason) {
          const closedTrade = engine.executionEngine.closeTrade(trade, state.currentPrice, closeReason, addLog);
          const idx = engine.activeTrades.indexOf(trade);
          if (idx >= 0) engine.activeTrades.splice(idx, 1);
          engine.closedTrades.unshift(closedTrade);
          if (engine.closedTrades.length > 100) engine.closedTrades.pop();
        }
      }
    }
  }

  // Update last scan results
  engine.lastScanResults = scanResults;
  engine.lastScanTime = Date.now();

  // Summary log
  if (newSignalCount > 0 || newTradeCount > 0 || exitSignalCount > 0) {
    const rejections = engine.executionEngine.getTradeRejections();
    const recentRejections = rejections.filter(r => Date.now() - r.timestamp < 60000);
    addLog('INFO', `📊 Scan: ${newSignalCount} signal(s), ${newTradeCount} trade(s), ${exitSignalCount} exit(s), ${recentRejections.length} rejection(s)`);
  }

  // Log regime-filtered stocks periodically
  const lastNearLogTime = (globalThis as any)['__LAST_REGIME_LOG__'] || 0;
  if (Date.now() - lastNearLogTime > 55000) {
    const nonTrendingResults = scanResults.filter(r => r.regimeInfo && r.regimeInfo.regime !== 'TRENDING');
    if (nonTrendingResults.length > 0) {
      const blocked = nonTrendingResults.slice(0, 5).map(r => {
        const regime = r.regimeInfo?.regime || '?';
        const blocker = r.regimeInfo?.blockingFilter || '?';
        return `${r.symbol}(${regime}:${blocker})`;
      }).join(', ');
      addLog('INFO', `⛔ Regime blocked: ${blocked}`);
    }
    (globalThis as any)['__LAST_REGIME_LOG__'] = Date.now();
  }
}

function runScanCycle() {
  runScanCycleAsync().catch(err => {
    addLog('ERROR', `Scan cycle error: ${err}`);
  });
}

// ============================================================
// Square off all trades
// ============================================================

function squareOffAllTrades(reason: string) {
  const engine = getEngine();
  for (const trade of [...engine.activeTrades]) {
    const state = engine.stocks.get(trade.stock);
    const closedTrade = engine.executionEngine.closeTrade(trade, state?.currentPrice || trade.entryPrice, reason, addLog);
    const idx = engine.activeTrades.indexOf(trade);
    if (idx >= 0) engine.activeTrades.splice(idx, 1);
    engine.closedTrades.unshift(closedTrade);
    if (engine.closedTrades.length > 100) engine.closedTrades.pop();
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
  engine.tickTimer = setInterval(runPriceTick, 8000);
  engine.scanTimer = setInterval(runScanCycle, 15000);
  runPriceTick();
  setTimeout(runScanCycle, 5000);
  addLog('INFO', '🤖 Bot started with Regime Engine! Pipeline: Data → Indicators → Regime → Signal → Execute');
  return true;
}

export function stopBot(): boolean {
  const engine = getEngine();
  if (!engine.isRunning) return false;
  engine.isRunning = false;
  if (engine.scanTimer) clearInterval(engine.scanTimer);
  if (engine.tickTimer) clearInterval(engine.tickTimer);
  engine.scanTimer = null;
  engine.tickTimer = null;
  squareOffAllTrades('BOT_STOPPED');
  addLog('INFO', '🛑 Bot stopped. All positions closed.');
  return true;
}

export function getBotState() {
  const engine = getEngine();

  // Only show stocks that are in the CURRENT watchlist
  const watchlistSet = new Set(engine.config.watchlist);
  const stockQuotes = Array.from(engine.stocks.entries())
    .filter(([symbol]) => watchlistSet.has(symbol))
    .map(([symbol, s]) => {
      const lastSignal = engine.recentSignals.find(sig => sig.stock === symbol);
      const activeTrade = engine.activeTrades.find(t => t.stock === symbol);
      const exitSignal = activeTrade
        ? engine.recentExitSignals.find(es => es.stock === symbol && es.tradeId === activeTrade.id)
        : null;
      return {
        symbol,
        price: s.currentPrice,
        indicators: s.indicators,
        recentCloses: s.candles.slice(-20).map(c => c.close),
        signalType: lastSignal?.signalType as ('BUY' | 'SELL' | 'NEUTRAL' | undefined),
        signalStrength: lastSignal?.signalStrength as (import('./types').SignalStrength | undefined),
        shouldOpenTrade: lastSignal?.shouldOpenTrade,
        exitSignal,
        activeTrade,
        regimeInfo: lastSignal?.regimeInfo || null,
        openingRange: s.openingRange,
      };
    });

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
    recentExitSignals: engine.recentExitSignals.slice(0, 20),
    dailyStats: engine.riskEngine.getDailyStats(),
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
    tradeRejections: engine.executionEngine.getTradeRejections(),
  };
}

export function updateBotConfig(newConfig: Partial<BotConfig>) {
  const engine = getEngine();

  if (newConfig.watchlist) {
    const oldWatchlist = engine.config.watchlist;
    const newWatchlistSet = new Set(newConfig.watchlist);
    const oldSet = new Set(oldWatchlist);
    const addedSymbols = newConfig.watchlist.filter(s => !oldSet.has(s));
    const removedSymbols = oldWatchlist.filter(s => !newWatchlistSet.has(s));

    addLog('INFO', `📊 Watchlist update: +${addedSymbols.length} added, -${removedSymbols.length} removed`);
    addLog('INFO', `📊 New watchlist: ${newConfig.watchlist.join(', ')}`);

    engine.config = { ...engine.config, ...newConfig };
    engine.riskEngine.updateConfig(engine.config);
    engine.executionEngine.updateConfig(engine.config);

    for (const symbol of addedSymbols) {
      clearCandleCache(symbol);
    }

    if (addedSymbols.length > 0) {
      addLog('INFO', `📊 Adding ${addedSymbols.length} new stock(s): ${addedSymbols.join(', ')}`);
      if (engine.isRunning) {
        for (const symbol of addedSymbols) {
          if (engine.stocks.has(symbol)) {
            engine.stocks.delete(symbol);
            addLog('INFO', `🔄 Cleared stale state for ${symbol} — will reinitialize with fresh data`);
          }
        }

        Promise.allSettled(addedSymbols.map(symbol => ensureStockInitialized(symbol)))
          .then(() => {
            addLog('INFO', `✅ New stocks initialized — regime-filtered signals will appear in next scan cycle`);
            setTimeout(runScanCycle, 2000);
          })
          .catch(() => {
            addLog('WARN', `⚠️ Some new stocks failed to initialize, will retry on scan cycle`);
          });
      }
    }

    for (const symbol of removedSymbols) {
      const activeTradesForStock = engine.activeTrades.filter(t => t.stock === symbol);
      if (activeTradesForStock.length > 0) {
        for (const trade of activeTradesForStock) {
          const state = engine.stocks.get(trade.stock);
          const closedTrade = engine.executionEngine.closeTrade(trade, state?.currentPrice || trade.entryPrice, 'REMOVED_FROM_WATCHLIST', addLog);
          const idx = engine.activeTrades.indexOf(trade);
          if (idx >= 0) engine.activeTrades.splice(idx, 1);
          engine.closedTrades.unshift(closedTrade);
          addLog('INFO', `Closed trade for ${symbol} (removed from watchlist)`);
        }
      }
      engine.stocks.delete(symbol);
      addLog('INFO', `Removed ${symbol} from scan list`);
    }

    engine.recentSignals = engine.recentSignals.filter(s => newWatchlistSet.has(s.stock));
    engine.recentExitSignals = engine.recentExitSignals.filter(s => newWatchlistSet.has(s.stock));
    engine.lastScanResults = engine.lastScanResults.filter(r => newWatchlistSet.has(r.symbol));
  } else {
    engine.config = { ...engine.config, ...newConfig };
    engine.riskEngine.updateConfig(engine.config);
    engine.executionEngine.updateConfig(engine.config);
    addLog('INFO', 'Configuration updated');
  }
}

export function closeTradeById(tradeId: string) {
  const engine = getEngine();
  const trade = engine.activeTrades.find(t => t.id === tradeId);
  if (trade) {
    const state = engine.stocks.get(trade.stock);
    const closedTrade = engine.executionEngine.closeTrade(trade, state?.currentPrice || trade.entryPrice, 'MANUAL_CLOSE', addLog);
    const idx = engine.activeTrades.indexOf(trade);
    if (idx >= 0) engine.activeTrades.splice(idx, 1);
    engine.closedTrades.unshift(closedTrade);
  }
}

export function getSymbols() {
  return getAvailableSymbols();
}

export function resetDailyStats() {
  const engine = getEngine();
  engine.riskEngine.resetDaily();
  addLog('INFO', 'Daily stats reset');
}

export function isLiveDataEnabled() {
  return getEngine().liveDataEnabled;
}

export function resetEngine() {
  const engine = getEngine();
  if (engine.isRunning) {
    if (engine.scanTimer) clearInterval(engine.scanTimer);
    if (engine.tickTimer) clearInterval(engine.tickTimer);
    squareOffAllTrades('ENGINE_RESET');
  }
  engine.isRunning = false;
  engine.stocks.clear();
  engine.activeTrades = [];
  engine.closedTrades = [];
  engine.recentSignals = [];
  engine.recentExitSignals = [];
  engine.logs = [];
  engine.latestQuotes = [];
  engine.scanTimer = null;
  engine.tickTimer = null;
  engine.lastScanResults = [];
  engine.lastScanTime = 0;
  engine.liveDataEnabled = true;
  engine.initializing.clear();
  engine.config = getDefaultConfig();
  engine.riskEngine = new RiskEngine(engine.config);
  engine.executionEngine = new ExecutionEngine(engine.config, engine.riskEngine);
  addLog('INFO', '🔄 Engine reset complete. Ready for fresh start with Regime Engine.');
}
