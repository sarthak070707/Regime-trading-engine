import { createServer } from 'http';
import { Server } from 'socket.io';
import { v4 as uuid } from 'uuid';
import { calculateAllIndicators } from './indicators';
import { runStrategy, isOppositeSignal } from './strategy';
import { RiskManager } from './risk-manager';
import { generateHistoricalCandles, generatePriceTick, generateCandleFromQuote, getAvailableSymbols } from './market-data';
import type { BotConfig, Trade, Signal, StockState, BotLogEntry, Candle, StockQuote } from './types';

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000,
  pingInterval: 25000,
  allowEIO3: true,
});

// ============================================================
// Default bot configuration
// ============================================================
const defaultConfig: BotConfig = {
  capital: 10000,
  riskPerTrade: 1.0,
  timeframe: '5m',
  dailyLossLimit: 3.0,
  maxOpenTrades: 2,
  targetRatio: 2.0,
  squareOffTime: '15:15',
  watchlist: ['RPOWER', 'YESBANK', 'SUZLON', 'IFCI', 'NMDC'],
};

// ============================================================
// Bot state
// ============================================================
let isRunning = false;
let config = { ...defaultConfig };
let riskManager = new RiskManager(config);
const stocks = new Map<string, StockState>();
const activeTrades: Trade[] = [];
const closedTrades: Trade[] = [];
const recentSignals: Signal[] = [];
const logs: BotLogEntry[] = [];
let scanInterval: ReturnType<typeof setInterval> | null = null;
let tickInterval: ReturnType<typeof setInterval> | null = null;

// ============================================================
// Logging
// ============================================================
function addLog(level: BotLogEntry['level'], message: string, data?: string) {
  const entry: BotLogEntry = {
    id: uuid(),
    level,
    message,
    data,
    timestamp: Date.now(),
  };
  logs.unshift(entry);
  if (logs.length > 200) logs.pop(); // Keep last 200

  // Broadcast log
  io.emit('bot:log', entry);
  console.log(`[${level}] ${message}`);
}

// ============================================================
// Initialize stock data
// ============================================================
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

// ============================================================
// Price tick simulation - runs every 2 seconds
// ============================================================
function runPriceTick() {
  const quotes: StockQuote[] = [];

  for (const symbol of config.watchlist) {
    const quote = generatePriceTick(symbol);
    quotes.push(quote);

    const state = stocks.get(symbol);
    if (state) {
      state.currentPrice = quote.price;
    }
  }

  // Broadcast current prices
  io.emit('market:quotes', quotes);
}

// ============================================================
// Main scan cycle - runs every 15 seconds (simulates candle close)
// ============================================================
function runScanCycle() {
  if (!isRunning) return;

  addLog('INFO', `Scan cycle started for ${config.watchlist.length} stocks`);

  // Check square-off time
  if (riskManager.isSquareOffTime()) {
    squareOffAllTrades('MARKET_CLOSE');
    addLog('WARN', 'Market closing time reached. All positions squared off.');
    return;
  }

  // Check daily loss limit
  if (riskManager.isDailyLossExceeded()) {
    addLog('WARN', `Daily loss limit exceeded! Daily P&L: ₹${riskManager.getDailyStats().dailyPnl}. Trading stopped for the day.`);
    io.emit('bot:daily-limit-reached', riskManager.getDailyStats());
    return;
  }

  for (const symbol of config.watchlist) {
    const state = stocks.get(symbol);
    if (!state) continue;

    // Generate a new candle from current price
    const newCandle: Candle = {
      timestamp: Date.now(),
      open: state.currentPrice * (1 + (Math.random() - 0.5) * 0.001),
      high: state.currentPrice * (1 + Math.random() * 0.003),
      low: state.currentPrice * (1 - Math.random() * 0.003),
      close: state.currentPrice,
      volume: Math.floor(Math.random() * 3000000) + 800000,
    };

    // Occasionally add volume spike to trigger signals
    if (Math.random() < 0.2) {
      newCandle.volume *= 2;
    }

    state.candles.push(newCandle);
    if (state.candles.length > 100) state.candles.shift();

    // Calculate indicators
    state.indicators = calculateAllIndicators(state.candles);
    if (!state.indicators) continue;

    // Run strategy
    const lastSignalType = state.lastSignal?.signalType || null;
    const result = runStrategy(
      symbol,
      state.currentPrice,
      state.indicators,
      state.candles,
      config.targetRatio,
      lastSignalType
    );

    if (result.signal) {
      // New signal generated!
      state.lastSignal = result.signal;
      recentSignals.unshift(result.signal);
      if (recentSignals.length > 50) recentSignals.pop();

      addLog('SIGNAL', `${result.signal.signalType} signal for ${symbol} at ₹${result.signal.entryPrice}`, JSON.stringify(result.reason));

      // Broadcast signal
      io.emit('signal:new', result.signal);

      // Check if we should execute this trade
      tryExecuteTrade(result.signal);
    }

    // Monitor active trades for this stock
    monitorTradesForStock(symbol, state.currentPrice);
  }

  // Broadcast updated state
  broadcastState();
}

// ============================================================
// Trade execution
// ============================================================
function tryExecuteTrade(signal: Signal) {
  // Risk checks
  if (!riskManager.canOpenTrade(activeTrades)) {
    addLog('WARN', `Trade skipped: Max open trades (${config.maxOpenTrades}) reached`);
    return;
  }

  if (riskManager.hasOpenTradeForStock(signal.stock, activeTrades)) {
    addLog('WARN', `Trade skipped: Already have open trade for ${signal.stock}`);
    return;
  }

  if (riskManager.isDailyLossExceeded()) {
    addLog('WARN', 'Trade skipped: Daily loss limit exceeded');
    return;
  }

  // Check if this is an opposite signal for any open trade
  for (const trade of activeTrades) {
    if (isOppositeSignal(trade.signalType, signal.signalType)) {
      // Close the opposite trade
      closeTrade(trade, trade.entryPrice, 'OPPOSITE_SIGNAL');
    }
  }

  // Calculate position size
  const quantity = riskManager.calculatePositionSize(signal.entryPrice, signal.stopLoss);
  if (quantity <= 0) {
    addLog('WARN', `Trade skipped: Position size is 0 for ${signal.stock}`);
    return;
  }

  // Execute trade
  const trade: Trade = {
    id: uuid(),
    stock: signal.stock,
    signalType: signal.signalType,
    entryPrice: signal.entryPrice,
    stopLoss: signal.stopLoss,
    target: signal.target,
    quantity,
    status: 'OPEN',
    entryTime: Date.now(),
  };

  activeTrades.push(trade);
  addLog('TRADE', `${trade.signalType} ${trade.quantity} ${trade.stock} @ ₹${trade.entryPrice} | SL: ₹${trade.stopLoss} | TGT: ₹${trade.target}`);
  io.emit('trade:opened', trade);
}

// ============================================================
// Monitor trades
// ============================================================
function monitorTradesForStock(symbol: string, currentPrice: number) {
  const tradesToClose: Trade[] = [];

  for (const trade of activeTrades) {
    if (trade.stock !== symbol) continue;

    // Update trailing stop
    const newTrailingStop = riskManager.calculateTrailingStop(trade, currentPrice);
    trade.trailingStop = newTrailingStop;

    // Check stop loss
    if (riskManager.isStopLossHit(trade, currentPrice)) {
      tradesToClose.push(trade);
      closeTrade(trade, currentPrice, 'STOP_LOSS_HIT');
      continue;
    }

    // Check target
    if (riskManager.isTargetHit(trade, currentPrice)) {
      tradesToClose.push(trade);
      closeTrade(trade, currentPrice, 'TARGET_HIT');
      continue;
    }

    // Check trailing stop
    if (riskManager.isTrailingStopHit(trade, currentPrice)) {
      tradesToClose.push(trade);
      closeTrade(trade, currentPrice, 'TRAILING_STOP');
      continue;
    }
  }
}

// ============================================================
// Close trade
// ============================================================
function closeTrade(trade: Trade, exitPrice: number, reason: Trade['exitReason']) {
  const { pnl, pnlPercent } = riskManager.calculatePnL(trade, exitPrice);
  
  trade.status = 'CLOSED';
  trade.exitPrice = Math.round(exitPrice * 100) / 100;
  trade.pnl = pnl;
  trade.pnlPercent = pnlPercent;
  trade.exitTime = Date.now();
  trade.exitReason = reason;

  // Move from active to closed
  const idx = activeTrades.indexOf(trade);
  if (idx >= 0) activeTrades.splice(idx, 1);
  closedTrades.unshift(trade);
  if (closedTrades.length > 100) closedTrades.pop();

  // Record result
  riskManager.recordTradeResult(pnl);

  addLog('TRADE', `CLOSED ${trade.signalType} ${trade.stock} @ ₹${exitPrice} | P&L: ₹${pnl} (${pnlPercent}%) | Reason: ${reason}`);
  io.emit('trade:closed', trade);
}

// ============================================================
// Square off all trades
// ============================================================
function squareOffAllTrades(reason: Trade['exitReason']) {
  // Close all active trades at current price
  const trades = [...activeTrades];
  for (const trade of trades) {
    const state = stocks.get(trade.stock);
    const exitPrice = state?.currentPrice || trade.entryPrice;
    closeTrade(trade, exitPrice, reason);
  }
}

// ============================================================
// Broadcast state
// ============================================================
function broadcastState() {
  const state = {
    isRunning,
    config,
    activeTrades,
    recentSignals: recentSignals.slice(0, 20),
    dailyStats: riskManager.getDailyStats(),
    stockQuotes: Array.from(stocks.entries()).map(([symbol, s]) => ({
      symbol,
      price: s.currentPrice,
      indicators: s.indicators,
    })),
    logs: logs.slice(0, 50),
  };

  io.emit('bot:state', state);
}

// ============================================================
// Bot control
// ============================================================
function startBot() {
  if (isRunning) return;

  isRunning = true;
  initializeStocks();

  // Price ticks every 2 seconds
  tickInterval = setInterval(runPriceTick, 2000);

  // Scan cycle every 15 seconds
  scanInterval = setInterval(runScanCycle, 15000);

  // Initial tick and scan
  runPriceTick();
  setTimeout(runScanCycle, 3000);

  addLog('INFO', '🤖 Bot started! Scanning market...');
  io.emit('bot:started');
  broadcastState();
}

function stopBot() {
  if (!isRunning) return;

  isRunning = false;
  if (scanInterval) clearInterval(scanInterval);
  if (tickInterval) clearInterval(tickInterval);
  scanInterval = null;
  tickInterval = null;

  // Square off all trades
  squareOffAllTrades('MARKET_CLOSE');

  addLog('INFO', '🛑 Bot stopped. All positions closed.');
  io.emit('bot:stopped');
  broadcastState();
}

// ============================================================
// Socket.io connection handling
// ============================================================
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  addLog('INFO', `Dashboard connected`);

  // Send current state on connection
  socket.emit('bot:state', {
    isRunning,
    config,
    activeTrades,
    recentSignals: recentSignals.slice(0, 20),
    dailyStats: riskManager.getDailyStats(),
    stockQuotes: Array.from(stocks.entries()).map(([symbol, s]) => ({
      symbol,
      price: s.currentPrice,
      indicators: s.indicators,
    })),
    logs: logs.slice(0, 50),
  });

  // Bot control
  socket.on('bot:start', () => {
    startBot();
  });

  socket.on('bot:stop', () => {
    stopBot();
  });

  // Config updates
  socket.on('config:update', (newConfig: Partial<BotConfig>) => {
    config = { ...config, ...newConfig };
    riskManager.updateConfig(config);
    addLog('INFO', 'Configuration updated', JSON.stringify(newConfig));
    broadcastState();
  });

  // Manual trade close
  socket.on('trade:close', (tradeId: string) => {
    const trade = activeTrades.find(t => t.id === tradeId);
    if (trade) {
      const state = stocks.get(trade.stock);
      const exitPrice = state?.currentPrice || trade.entryPrice;
      closeTrade(trade, exitPrice, 'OPPOSITE_SIGNAL');
      broadcastState();
    }
  });

  // Watchlist update
  socket.on('watchlist:update', (watchlist: string[]) => {
    config.watchlist = watchlist;
    // Initialize new stocks
    for (const symbol of watchlist) {
      if (!stocks.has(symbol)) {
        const candles = generateHistoricalCandles(symbol, 60);
        stocks.set(symbol, {
          symbol,
          candles,
          indicators: calculateAllIndicators(candles),
          currentPrice: candles[candles.length - 1].close,
          lastSignal: null,
        });
        addLog('INFO', `Added ${symbol} to watchlist`);
      }
    }
    riskManager.updateConfig(config);
    broadcastState();
  });

  // Get available symbols
  socket.on('symbols:get', () => {
    socket.emit('symbols:list', getAvailableSymbols());
  });

  // Get trade history
  socket.on('trades:history', () => {
    socket.emit('trades:history', closedTrades.slice(0, 50));
  });

  // Reset daily stats
  socket.on('stats:reset', () => {
    riskManager.resetDaily();
    addLog('INFO', 'Daily stats reset');
    broadcastState();
  });

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// ============================================================
// Start server
// ============================================================
const PORT = 3002;
httpServer.listen(PORT, () => {
  console.log(`Trading Bot service running on port ${PORT}`);
  addLog('INFO', `Trading Bot service initialized on port ${PORT}`);
});

process.on('SIGTERM', () => {
  stopBot();
  httpServer.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  stopBot();
  httpServer.close(() => process.exit(0));
});
