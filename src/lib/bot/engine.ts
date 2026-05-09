import { calculateAllIndicators } from './indicators';
import { runDetailedStrategy, isOppositeSignal, checkExitConditions } from './strategy';
import { RiskManager } from './risk-manager';
import { calculateOpeningRange, isSessionTradable, getMarketSession } from './regimeFilter';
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
import type { BotConfig, Trade, Signal, StockState, BotLogEntry, Candle, StockQuote, DailyStats, MarketStatus, ScanResult, ExitSignal, SignalType } from './types';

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
  recentExitSignals: ExitSignal[];
  logs: BotLogEntry[];
  latestQuotes: StockQuote[];
  scanTimer: ReturnType<typeof setInterval> | null;
  tickTimer: ReturnType<typeof setInterval> | null;
  liveDataEnabled: boolean;
  lastScanResults: ScanResult[];
  lastScanTime: number;
  /** Track which symbols are currently being initialized (prevent duplicate init) */
  initializing: Set<string>;
  /** Track last trade execution time per stock (for trade cooldown only, NOT signal cooldown) */
  lastTradeTime: Map<string, number>;
}

const GLOBAL_KEY = '__INTRADAY_BOT_ENGINE_V4__' as const;

// Clean up old engines from previous versions
function cleanupOldEngines() {
  const oldKeys = ['__INTRADAY_BOT_ENGINE_V2__', '__INTRADAY_BOT_ENGINE_V3__'];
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

// Trade cooldown: how long before opening a NEW trade for the same stock (5 min)
const TRADE_COOLDOWN_MS = 5 * 60 * 1000;

function getEngine(): EngineState {
  cleanupOldEngines();

  if (!(globalThis as any)[GLOBAL_KEY]) {
    (globalThis as any)[GLOBAL_KEY] = {
      isRunning: false,
      config: {
        capital: 10000,
        riskPerTrade: 1.0,
        timeframe: '5m',
        dailyLossLimit: 3.0,
        maxOpenTrades: 5,
        targetRatio: 2.0,
        squareOffTime: '15:15',
        watchlist: [...DEFAULT_WATCHLIST],
      },
      riskManager: new RiskManager({
        capital: 10000,
        riskPerTrade: 1.0,
        timeframe: '5m',
        dailyLossLimit: 3.0,
        maxOpenTrades: 5,
        targetRatio: 2.0,
        squareOffTime: '15:15',
        watchlist: [...DEFAULT_WATCHLIST],
      }),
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
      lastTradeTime: new Map<string, number>(),
    } satisfies EngineState;
  }
  // Ensure new fields exist (for engines created before these were added)
  const engine = (globalThis as any)[GLOBAL_KEY] as EngineState;
  if (!engine.initializing) engine.initializing = new Set<string>();
  if (!engine.lastTradeTime) engine.lastTradeTime = new Map<string, number>();
  if (!engine.recentExitSignals) engine.recentExitSignals = [];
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
  const hours = istTime.getHours();
  const minutes = istTime.getMinutes();
  const totalMinutes = hours * 60 + minutes;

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

    // Calculate opening range from today's candles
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
      // First time getting opening range
      state.openingRange = newRange;
      if (newRange.ready) {
        addLog('INFO', `📏 ${state.symbol} Opening Range: ₹${newRange.low.toFixed(2)} - ₹${newRange.high.toFixed(2)} (range: ₹${newRange.range.toFixed(2)})`);
      }
    }
    // Keep the opening range — it doesn't change once established
  }
}

// ============================================================
// Scan cycle (runs every 15s)
// ============================================================

async function runScanCycleAsync() {
  const engine = getEngine();
  if (!engine.isRunning) return;

  const marketStatus = getMarketStatus();
  const session = getMarketSession();

  if (engine.lastScanTime === 0 || Date.now() - engine.lastScanTime > 60000) {
    addLog('INFO', `📊 Scanning ${engine.config.watchlist.length} stocks [Market: ${marketStatus}, Session: ${session}]...`);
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

  // Check lunch session — close positions if needed and block new trades
  if (session === 'LUNCH') {
    // Log once per scan cycle during lunch
    if (engine.lastScanTime === 0 || Date.now() - engine.lastScanTime > 60000) {
      addLog('INFO', `🍽️ Lunch session (12:00-13:30 IST) — no new trades. Monitoring existing positions.`);
    }
  }

  // First: ensure all watchlist stocks are initialized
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

      // Run strategy with REGIME FILTER
      // Pipeline: Indicators → Regime Filter → Signal → Trade
      const result = runDetailedStrategy(
        symbol,
        state.currentPrice,
        state.indicators,
        state.candles,
        engine.config.targetRatio,
        state.lastSignal?.signalType || null,
        0,  // No cooldown on signal display
        state.openingRange  // Pass opening range for ORB logic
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
          // Store exit signal for display
          engine.recentExitSignals.unshift(exitSignal);
          if (engine.recentExitSignals.length > 30) engine.recentExitSignals.pop();
          exitSignalCount++;

          // Auto-close IMMEDIATE urgency trades
          if (exitSignal.urgency === 'IMMEDIATE') {
            closeTrade(activeTradeForSymbol, state.currentPrice, exitSignal.exitReason);
            addLog('TRADE', `🚨 AUTO-EXIT ${activeTradeForSymbol.signalType} ${activeTradeForSymbol.stock} | Reason: ${exitSignal.exitReason} | P&L: ₹${exitSignal.pnl}`);
          }
        }

        // Update trailing stop for the trade
        activeTradeForSymbol.trailingStop = engine.riskManager.calculateTrailingStop(activeTradeForSymbol, state.currentPrice);
      }

      scanResults.push({
        ...result,
        exitSignal,
      });

      // Update the stock's current signal (for display)
      if (result.signal) {
        state.lastSignal = result.signal;
        state.lastSignalTimestamp = Date.now();

        // Add to recent signals (keep last 50)
        engine.recentSignals.unshift(result.signal);
        if (engine.recentSignals.length > 50) engine.recentSignals.pop();
        newSignalCount++;

        // Only execute TRADE if:
        // 1. shouldOpenTrade is true (4/6+ conditions met)
        // 2. Signal is NOT NEUTRAL (regime filter approved)
        // 3. Session allows trading (not lunch, not opening range)
        // 4. No existing trade for this stock
        const signalType = result.signal.signalType;
        const isTradeableSignal = signalType === 'BUY' || signalType === 'SELL';
        const sessionOk = isSessionTradable();

        if (result.signal.shouldOpenTrade && isTradeableSignal && sessionOk && !activeTradeForSymbol) {
          const tradeExecuted = tryExecuteTrade(result.signal);
          if (tradeExecuted) {
            newTradeCount++;
            engine.lastTradeTime.set(symbol, Date.now());
          }
        } else if (result.signal.shouldOpenTrade && signalType === 'NEUTRAL') {
          // NEUTRAL signal with shouldOpenTrade — regime blocked the trade
          if (newTradeCount === 0) {
            // Only log if no trades were executed (to reduce noise)
          }
        }
      }

      monitorTradesForStock(symbol, state.currentPrice);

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
        monitorTradesForStock(trade.stock, state.currentPrice);
      }
    }
  }

  // Update last scan results
  engine.lastScanResults = scanResults;
  engine.lastScanTime = Date.now();

  // Summary log
  if (newSignalCount > 0 || newTradeCount > 0 || exitSignalCount > 0) {
    const neutralCount = engine.recentSignals.filter(s => s.signalType === 'NEUTRAL').length;
    addLog('INFO', `📊 Scan: ${newSignalCount} signal(s), ${newTradeCount} trade(s), ${exitSignalCount} exit(s), ${neutralCount} blocked by regime`);
  }

  // Log regime-filtered stocks periodically
  const lastNearLogTime = (globalThis as any)['__LAST_NEAR_LOG__'] || 0;
  if (Date.now() - lastNearLogTime > 55000) {
    const neutralResults = scanResults.filter(r => r.signal?.signalType === 'NEUTRAL');
    if (neutralResults.length > 0) {
      const blocked = neutralResults.slice(0, 5).map(r => {
        const blockedFilter = r.regimeInfo?.filters.find(f => !f.passed);
        return `${r.symbol}(${blockedFilter?.filter || '?'})`;
      }).join(', ');
      addLog('INFO', `⛔ Regime blocked: ${blocked}`);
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
// Trade execution — separated from signal generation
// ============================================================

function tryExecuteTrade(signal: Signal): boolean {
  const engine = getEngine();

  if (!signal.shouldOpenTrade) {
    return false;
  }

  // Block NEUTRAL signals from becoming trades
  if (signal.signalType === 'NEUTRAL') {
    addLog('INFO', `⛔ Trade blocked for ${signal.stock} — regime is NEUTRAL`);
    return false;
  }

  // Block trades during non-tradable sessions
  if (!isSessionTradable()) {
    addLog('INFO', `⛔ Trade blocked for ${signal.stock} — session not tradable (${getMarketSession()})`);
    return false;
  }

  // Check trade cooldown (5 min) for this stock
  const lastTrade = engine.lastTradeTime.get(signal.stock) || 0;
  if (Date.now() - lastTrade < TRADE_COOLDOWN_MS) {
    addLog('INFO', `⏳ Trade cooldown active for ${signal.stock} (${Math.ceil((TRADE_COOLDOWN_MS - (Date.now() - lastTrade)) / 1000)}s remaining)`);
    return false;
  }

  if (!engine.riskManager.canOpenTrade(engine.activeTrades)) {
    addLog('WARN', `Max open trades (${engine.config.maxOpenTrades}) reached — skipping ${signal.stock}`);
    return false;
  }

  if (engine.riskManager.hasOpenTradeForStock(signal.stock, engine.activeTrades)) {
    addLog('INFO', `Already have open trade for ${signal.stock}`);
    return false;
  }

  if (engine.riskManager.isDailyLossExceeded()) {
    addLog('WARN', 'Daily loss limit exceeded');
    return false;
  }

  // Close opposite trades
  for (const trade of engine.activeTrades) {
    if (trade.signalType !== signal.signalType && (signal.signalType === 'BUY' || signal.signalType === 'SELL')) {
      if (isOppositeSignal(trade.signalType, signal.signalType as 'BUY' | 'SELL')) {
        closeTrade(trade, trade.entryPrice, 'OPPOSITE_SIGNAL');
      }
    }
  }

  const quantity = engine.riskManager.calculatePositionSize(signal.entryPrice, signal.stopLoss);
  if (quantity <= 0) {
    addLog('WARN', `Position size is 0 for ${signal.stock}`);
    return false;
  }

  const trade: Trade = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    stock: signal.stock, signalType: signal.signalType as 'BUY' | 'SELL',
    entryPrice: signal.entryPrice, stopLoss: signal.stopLoss, target: signal.target,
    quantity, status: 'OPEN', entryTime: Date.now(),
  };
  engine.activeTrades.push(trade);

  const regimeLabel = signal.regimeInfo?.regime || '?';
  addLog('TRADE', `📈 OPENED ${trade.signalType} [${signal.signalStrength}] ${trade.quantity} ${trade.stock} @ ₹${trade.entryPrice} | SL: ₹${trade.stopLoss} | TGT: ₹${trade.target} | Regime: ${regimeLabel}`);
  return true;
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

  // Reset trade cooldown so this stock can open a new trade sooner
  engine.lastTradeTime.delete(trade.stock);

  // Clean up stale exit signals for this trade
  engine.recentExitSignals = engine.recentExitSignals.filter(
    es => es.tradeId !== trade.id
  );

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
  engine.tickTimer = setInterval(runPriceTick, 8000);
  engine.scanTimer = setInterval(runScanCycle, 15000);
  runPriceTick();
  setTimeout(runScanCycle, 5000);
  addLog('INFO', '🤖 Bot started with Regime Filter! Pipeline: Indicators → Regime → Signal → Trade');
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

  // Only show stocks that are in the CURRENT watchlist
  const watchlistSet = new Set(engine.config.watchlist);
  const stockQuotes = Array.from(engine.stocks.entries())
    .filter(([symbol]) => watchlistSet.has(symbol))
    .map(([symbol, s]) => {
      // Get the most recent signal for this stock
      const lastSignal = engine.recentSignals.find(sig => sig.stock === symbol);
      // Get active trade for this stock
      const activeTrade = engine.activeTrades.find(t => t.stock === symbol);
      // Get exit signal for this stock — ONLY if there's an active trade (prevent stale signals)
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

  // Enrich signals with strength alias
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

  // If watchlist is being updated, handle it specially
  if (newConfig.watchlist) {
    const oldWatchlist = engine.config.watchlist;
    const newWatchlistSet = new Set(newConfig.watchlist);
    const oldSet = new Set(oldWatchlist);
    const addedSymbols = newConfig.watchlist.filter(s => !oldSet.has(s));
    const removedSymbols = oldWatchlist.filter(s => !newWatchlistSet.has(s));

    addLog('INFO', `📊 Watchlist update: +${addedSymbols.length} added, -${removedSymbols.length} removed`);
    addLog('INFO', `📊 New watchlist: ${newConfig.watchlist.join(', ')}`);

    // Update config FIRST
    engine.config = { ...engine.config, ...newConfig };
    engine.riskManager.updateConfig(engine.config);

    // Clear candle cache for new symbols so they fetch fresh data
    for (const symbol of addedSymbols) {
      clearCandleCache(symbol);
    }

    if (addedSymbols.length > 0) {
      addLog('INFO', `📊 Adding ${addedSymbols.length} new stock(s): ${addedSymbols.join(', ')}`);
      if (engine.isRunning) {
        // Remove stale state for re-added stocks
        for (const symbol of addedSymbols) {
          if (engine.stocks.has(symbol)) {
            engine.stocks.delete(symbol);
            addLog('INFO', `🔄 Cleared stale state for ${symbol} — will reinitialize with fresh data`);
          }
        }

        Promise.allSettled(addedSymbols.map(symbol => ensureStockInitialized(symbol)))
          .then(() => {
            addLog('INFO', `✅ New stocks initialized — regime-filtered signals will appear in next scan cycle`);
            // Force an immediate scan cycle
            setTimeout(runScanCycle, 2000);
          })
          .catch(() => {
            addLog('WARN', `⚠️ Some new stocks failed to initialize, will retry on scan cycle`);
          });
      }
    }

    // Remove stocks no longer in watchlist — close their trades first
    for (const symbol of removedSymbols) {
      const activeTradesForStock = engine.activeTrades.filter(t => t.stock === symbol);
      if (activeTradesForStock.length > 0) {
        for (const trade of activeTradesForStock) {
          const state = engine.stocks.get(trade.stock);
          closeTrade(trade, state?.currentPrice || trade.entryPrice, 'REMOVED_FROM_WATCHLIST');
          addLog('INFO', `Closed trade for ${symbol} (removed from watchlist)`);
        }
      }
      engine.stocks.delete(symbol);
      engine.lastTradeTime.delete(symbol);
      addLog('INFO', `Removed ${symbol} from scan list`);
    }

    // Filter signals and scan results to current watchlist
    engine.recentSignals = engine.recentSignals.filter(s => newWatchlistSet.has(s.stock));
    engine.recentExitSignals = engine.recentExitSignals.filter(s => newWatchlistSet.has(s.stock));
    engine.lastScanResults = engine.lastScanResults.filter(r => newWatchlistSet.has(r.symbol));
  } else {
    engine.config = { ...engine.config, ...newConfig };
    engine.riskManager.updateConfig(engine.config);
    addLog('INFO', 'Configuration updated');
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
  engine.lastTradeTime.clear();
  engine.config = {
    capital: 10000,
    riskPerTrade: 1.0,
    timeframe: '5m',
    dailyLossLimit: 3.0,
    maxOpenTrades: 5,
    targetRatio: 2.0,
    squareOffTime: '15:15',
    watchlist: [...DEFAULT_WATCHLIST],
  };
  engine.riskManager = new RiskManager(engine.config);
  addLog('INFO', '🔄 Engine reset complete. Ready for fresh start with regime filter.');
}
