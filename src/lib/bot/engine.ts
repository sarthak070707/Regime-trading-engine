import { calculateAllIndicators } from './indicators';
import { runStrategy, isOppositeSignal } from './strategy';
import { RiskManager } from './risk-manager';
import {
  fetchLiveQuotes,
  fetchHistoricalCandles,
  generatePriceTick,
  generateHistoricalCandles,
  getAvailableSymbols,
  getSymbolName,
  NSE_SYMBOLS,
} from './market-data';
import type { BotConfig, Trade, Signal, StockState, BotLogEntry, Candle, StockQuote, DailyStats } from './types';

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
}

const GLOBAL_KEY = '__INTRADAY_BOT_ENGINE__' as const;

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
        watchlist: ['RELIANCE', 'SBIN', 'TATASTEEL', 'HDFCBANK', 'INFY'],
      },
      riskManager: new RiskManager({
        capital: 10000,
        riskPerTrade: 1.0,
        timeframe: '5m',
        dailyLossLimit: 3.0,
        maxOpenTrades: 2,
        targetRatio: 2.0,
        squareOffTime: '15:15',
        watchlist: ['RELIANCE', 'SBIN', 'TATASTEEL', 'HDFCBANK', 'INFY'],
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
    } satisfies EngineState;
  }
  return (globalThis as any)[GLOBAL_KEY];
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
// Initialize stocks with LIVE historical data
// ============================================================

async function initializeStocksAsync() {
  const engine = getEngine();
  addLog('INFO', `🔄 Initializing ${engine.config.watchlist.length} stocks with live market data...`);

  for (const symbol of engine.config.watchlist) {
    if (!NSE_SYMBOLS[symbol]) {
      addLog('WARN', `Unknown symbol: ${symbol}. Skipping.`);
      continue;
    }

    if (!engine.stocks.has(symbol)) {
      let candles: Candle[];
      try {
        const interval = engine.config.timeframe === '15m' ? '15m' : '5m';
        candles = await fetchHistoricalCandles(symbol, interval, '5d');
        addLog('INFO', `✅ Loaded ${candles.length} live candles for ${getSymbolName(symbol)} (${symbol})`);
      } catch {
        candles = generateHistoricalCandles(symbol, 60);
        addLog('WARN', `⚠️ Fallback to simulated data for ${symbol}`);
      }

      const indicators = calculateAllIndicators(candles);
      engine.stocks.set(symbol, {
        symbol,
        candles,
        indicators,
        currentPrice: candles[candles.length - 1].close,
        lastSignal: null,
      });
    }
  }

  // Initial quote fetch
  await refreshQuotes();
  addLog('INFO', '🤖 Initialization complete! Ready to scan market.');
}

function initializeStocks() {
  const engine = getEngine();
  // If already initialized and has stocks, skip
  if (engine.stocks.size > 0) {
    addLog('INFO', 'Stocks already initialized, refreshing quotes...');
    refreshQuotes().catch(() => {});
    return;
  }
  initializeStocksAsync().catch(err => {
    addLog('ERROR', `Failed to initialize stocks: ${err}`);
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
// Price tick (runs every 5s)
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
// Scan cycle (runs every 20s)
// ============================================================

async function runScanCycleAsync() {
  const engine = getEngine();
  if (!engine.isRunning) return;
  addLog('INFO', `📊 Scanning ${engine.config.watchlist.length} stocks for signals...`);

  if (engine.riskManager.isSquareOffTime()) {
    squareOffAllTrades('MARKET_CLOSE');
    addLog('WARN', '⏰ Market closing time reached. All positions squared off.');
    return;
  }
  if (engine.riskManager.isDailyLossExceeded()) {
    addLog('WARN', '🛑 Daily loss limit exceeded! No new trades.');
    return;
  }

  for (const symbol of engine.config.watchlist) {
    const state = engine.stocks.get(symbol);
    if (!state) continue;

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
      if (!state.indicators) continue;

      const result = runStrategy(
        symbol,
        state.currentPrice,
        state.indicators,
        state.candles,
        engine.config.targetRatio,
        state.lastSignal?.signalType || null
      );

      if (result.signal) {
        state.lastSignal = result.signal;
        engine.recentSignals.unshift(result.signal);
        if (engine.recentSignals.length > 50) engine.recentSignals.pop();
        addLog('SIGNAL', `🟢 ${result.signal.signalType} signal for ${symbol} at ₹${result.signal.entryPrice}`, result.reason);
        tryExecuteTrade(result.signal);
      }

      monitorTradesForStock(symbol, state.currentPrice);

    } catch (error) {
      addLog('ERROR', `Scan failed for ${symbol}: ${error}`);
    }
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
  addLog('TRADE', `📈 OPENED ${trade.signalType} ${trade.quantity} ${trade.stock} @ ₹${trade.entryPrice}`);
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
  engine.tickTimer = setInterval(runPriceTick, 5000);
  engine.scanTimer = setInterval(runScanCycle, 20000);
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
  return {
    isRunning: engine.isRunning,
    config: engine.config,
    activeTrades: [...engine.activeTrades],
    recentSignals: engine.recentSignals.slice(0, 20),
    dailyStats: engine.riskManager.getDailyStats(),
    stockQuotes: Array.from(engine.stocks.entries()).map(([symbol, s]) => ({
      symbol, price: s.currentPrice, indicators: s.indicators,
    })),
    quotes: [...engine.latestQuotes],
    closedTrades: engine.closedTrades.slice(0, 50),
    logs: engine.logs.slice(0, 50),
    isConnected: true,
    liveDataEnabled: engine.liveDataEnabled,
  };
}

export function updateBotConfig(newConfig: Partial<BotConfig>) {
  const engine = getEngine();
  engine.config = { ...engine.config, ...newConfig };
  engine.riskManager.updateConfig(engine.config);
  addLog('INFO', 'Configuration updated');
  if (newConfig.watchlist) {
    for (const symbol of newConfig.watchlist) {
      if (!engine.stocks.has(symbol)) {
        fetchHistoricalCandles(symbol, engine.config.timeframe === '15m' ? '15m' : '5m', '5d')
          .then(candles => {
            engine.stocks.set(symbol, {
              symbol,
              candles,
              indicators: calculateAllIndicators(candles),
              currentPrice: candles[candles.length - 1].close,
              lastSignal: null,
            });
            addLog('INFO', `✅ Added ${getSymbolName(symbol)} with ${candles.length} live candles`);
          })
          .catch(() => {
            const candles = generateHistoricalCandles(symbol, 60);
            engine.stocks.set(symbol, {
              symbol, candles, indicators: calculateAllIndicators(candles),
              currentPrice: candles[candles.length - 1].close, lastSignal: null,
            });
            addLog('WARN', `⚠️ Added ${symbol} with fallback data`);
          });
      }
    }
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
