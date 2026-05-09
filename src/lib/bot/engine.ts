import { calculateAllIndicators } from './indicators';
import { runStrategy, isOppositeSignal } from './strategy';
import { RiskManager } from './risk-manager';
import { generateHistoricalCandles, generatePriceTick, getAvailableSymbols } from './market-data';
import type { BotConfig, Trade, Signal, StockState, BotLogEntry, Candle, StockQuote, DailyStats } from './types';

// ============================================================
// Singleton Trading Bot Engine (runs in-process)
// ============================================================

let isRunning = false;
let config: BotConfig = {
  capital: 10000,
  riskPerTrade: 1.0,
  timeframe: '5m',
  dailyLossLimit: 3.0,
  maxOpenTrades: 2,
  targetRatio: 2.0,
  squareOffTime: '15:15',
  watchlist: ['RPOWER', 'YESBANK', 'SUZLON', 'IFCI', 'NMDC'],
};
let riskManager = new RiskManager(config);
const stocks = new Map<string, StockState>();
const activeTrades: Trade[] = [];
const closedTrades: Trade[] = [];
const recentSignals: Signal[] = [];
const logs: BotLogEntry[] = [];
const latestQuotes: StockQuote[] = [];
let scanTimer: ReturnType<typeof setInterval> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;

function addLog(level: BotLogEntry['level'], message: string, data?: string) {
  const entry: BotLogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    level, message, data, timestamp: Date.now(),
  };
  logs.unshift(entry);
  if (logs.length > 200) logs.pop();
  console.log(`[${level}] ${message}`);
}

function initializeStocks() {
  for (const symbol of config.watchlist) {
    if (!stocks.has(symbol)) {
      const candles = generateHistoricalCandles(symbol, 60);
      stocks.set(symbol, {
        symbol,
        candles,
        indicators: calculateAllIndicators(candles),
        currentPrice: candles[candles.length - 1].close,
        lastSignal: null,
      });
      addLog('INFO', `Initialized ${symbol} with ${candles.length} candles`);
    }
  }
}

function runPriceTick() {
  latestQuotes.length = 0;
  for (const symbol of config.watchlist) {
    const quote = generatePriceTick(symbol);
    latestQuotes.push(quote);
    const state = stocks.get(symbol);
    if (state) state.currentPrice = quote.price;
  }
}

function runScanCycle() {
  if (!isRunning) return;
  addLog('INFO', `Scan cycle for ${config.watchlist.length} stocks`);

  if (riskManager.isSquareOffTime()) {
    squareOffAllTrades('MARKET_CLOSE');
    addLog('WARN', 'Market closing time. All positions squared off.');
    return;
  }
  if (riskManager.isDailyLossExceeded()) {
    addLog('WARN', 'Daily loss limit exceeded!');
    return;
  }

  for (const symbol of config.watchlist) {
    const state = stocks.get(symbol);
    if (!state) continue;

    const newCandle: Candle = {
      timestamp: Date.now(),
      open: state.currentPrice * (1 + (Math.random() - 0.5) * 0.001),
      high: state.currentPrice * (1 + Math.random() * 0.003),
      low: state.currentPrice * (1 - Math.random() * 0.003),
      close: state.currentPrice,
      volume: Math.floor(Math.random() * 3000000) + 800000,
    };
    if (Math.random() < 0.2) newCandle.volume *= 2;

    state.candles.push(newCandle);
    if (state.candles.length > 100) state.candles.shift();

    state.indicators = calculateAllIndicators(state.candles);
    if (!state.indicators) continue;

    const result = runStrategy(symbol, state.currentPrice, state.indicators, state.candles, config.targetRatio, state.lastSignal?.signalType || null);

    if (result.signal) {
      state.lastSignal = result.signal;
      recentSignals.unshift(result.signal);
      if (recentSignals.length > 50) recentSignals.pop();
      addLog('SIGNAL', `${result.signal.signalType} signal for ${symbol} at ₹${result.signal.entryPrice}`, result.reason);
      tryExecuteTrade(result.signal);
    }

    monitorTradesForStock(symbol, state.currentPrice);
  }
}

function tryExecuteTrade(signal: Signal) {
  if (!riskManager.canOpenTrade(activeTrades)) { addLog('WARN', 'Max open trades reached'); return; }
  if (riskManager.hasOpenTradeForStock(signal.stock, activeTrades)) { addLog('WARN', `Already have open trade for ${signal.stock}`); return; }
  if (riskManager.isDailyLossExceeded()) { addLog('WARN', 'Daily loss limit exceeded'); return; }

  for (const trade of activeTrades) {
    if (isOppositeSignal(trade.signalType, signal.signalType)) {
      closeTrade(trade, trade.entryPrice, 'OPPOSITE_SIGNAL');
    }
  }

  const quantity = riskManager.calculatePositionSize(signal.entryPrice, signal.stopLoss);
  if (quantity <= 0) { addLog('WARN', `Position size is 0 for ${signal.stock}`); return; }

  const trade: Trade = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    stock: signal.stock, signalType: signal.signalType,
    entryPrice: signal.entryPrice, stopLoss: signal.stopLoss, target: signal.target,
    quantity, status: 'OPEN', entryTime: Date.now(),
  };
  activeTrades.push(trade);
  addLog('TRADE', `${trade.signalType} ${trade.quantity} ${trade.stock} @ ₹${trade.entryPrice}`);
}

function monitorTradesForStock(symbol: string, currentPrice: number) {
  for (const trade of [...activeTrades]) {
    if (trade.stock !== symbol) continue;
    trade.trailingStop = riskManager.calculateTrailingStop(trade, currentPrice);
    if (riskManager.isStopLossHit(trade, currentPrice)) { closeTrade(trade, currentPrice, 'STOP_LOSS_HIT'); continue; }
    if (riskManager.isTargetHit(trade, currentPrice)) { closeTrade(trade, currentPrice, 'TARGET_HIT'); continue; }
    if (riskManager.isTrailingStopHit(trade, currentPrice)) { closeTrade(trade, currentPrice, 'TRAILING_STOP'); continue; }
  }
}

function closeTrade(trade: Trade, exitPrice: number, reason: string) {
  const { pnl, pnlPercent } = riskManager.calculatePnL(trade, exitPrice);
  trade.status = 'CLOSED';
  trade.exitPrice = Math.round(exitPrice * 100) / 100;
  trade.pnl = pnl; trade.pnlPercent = pnlPercent;
  trade.exitTime = Date.now(); trade.exitReason = reason;
  const idx = activeTrades.indexOf(trade);
  if (idx >= 0) activeTrades.splice(idx, 1);
  closedTrades.unshift(trade);
  if (closedTrades.length > 100) closedTrades.pop();
  riskManager.recordTradeResult(pnl);
  addLog('TRADE', `CLOSED ${trade.signalType} ${trade.stock} @ ₹${exitPrice} | P&L: ₹${pnl} (${pnlPercent}%)`);
}

function squareOffAllTrades(reason: string) {
  for (const trade of [...activeTrades]) {
    const state = stocks.get(trade.stock);
    closeTrade(trade, state?.currentPrice || trade.entryPrice, reason);
  }
}

// ============================================================
// Public API
// ============================================================

export function startBot(): boolean {
  if (isRunning) return false;
  isRunning = true;
  initializeStocks();
  tickTimer = setInterval(runPriceTick, 2000);
  scanTimer = setInterval(runScanCycle, 15000);
  runPriceTick();
  setTimeout(runScanCycle, 3000);
  addLog('INFO', '🤖 Bot started! Scanning market...');
  return true;
}

export function stopBot(): boolean {
  if (!isRunning) return false;
  isRunning = false;
  if (scanTimer) clearInterval(scanTimer);
  if (tickTimer) clearInterval(tickTimer);
  scanTimer = null; tickTimer = null;
  squareOffAllTrades('MARKET_CLOSE');
  addLog('INFO', '🛑 Bot stopped. All positions closed.');
  return true;
}

export function getBotState() {
  return {
    isRunning,
    config,
    activeTrades: [...activeTrades],
    recentSignals: recentSignals.slice(0, 20),
    dailyStats: riskManager.getDailyStats(),
    stockQuotes: Array.from(stocks.entries()).map(([symbol, s]) => ({
      symbol, price: s.currentPrice, indicators: s.indicators,
    })),
    quotes: [...latestQuotes],
    closedTrades: closedTrades.slice(0, 50),
    logs: logs.slice(0, 50),
    isConnected: true, // Always true since it's in-process
  };
}

export function updateBotConfig(newConfig: Partial<BotConfig>) {
  config = { ...config, ...newConfig };
  riskManager.updateConfig(config);
  addLog('INFO', 'Configuration updated');
  // Initialize new stocks in watchlist
  if (newConfig.watchlist) {
    for (const symbol of newConfig.watchlist) {
      if (!stocks.has(symbol)) {
        const candles = generateHistoricalCandles(symbol, 60);
        stocks.set(symbol, { symbol, candles, indicators: calculateAllIndicators(candles), currentPrice: candles[candles.length - 1].close, lastSignal: null });
        addLog('INFO', `Added ${symbol} to watchlist`);
      }
    }
  }
}

export function closeTradeById(tradeId: string) {
  const trade = activeTrades.find(t => t.id === tradeId);
  if (trade) {
    const state = stocks.get(trade.stock);
    closeTrade(trade, state?.currentPrice || trade.entryPrice, 'MANUAL_CLOSE');
  }
}

export function getSymbols() {
  return getAvailableSymbols();
}

export function resetDailyStats() {
  riskManager.resetDaily();
  addLog('INFO', 'Daily stats reset');
}
