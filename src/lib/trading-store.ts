import { create } from 'zustand';

export interface StockQuote {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  high: number;
  low: number;
  open: number;
}

export interface Indicators {
  rsi: number;
  ema9: number;
  ema20: number;
  adx: number;
  plusDI: number;
  minusDI: number;
  volumeSpike: boolean;
  currentVolume: number;
  avgVolume: number;
}

export type SignalStrength = 'STRONG' | 'MODERATE' | 'WEAK';

export type ExitReason = 
  | 'STOP_LOSS_HIT'
  | 'TARGET_HIT'
  | 'TRAILING_STOP'
  | 'SIGNAL_REVERSAL'
  | 'RSI_OVERBOUGHT'
  | 'RSI_OVERSOLD'
  | 'EMA_CROSSOVER'
  | 'OPPOSITE_SIGNAL'
  | 'MARKET_CLOSE'
  | 'MANUAL_CLOSE'
  | 'REMOVED_FROM_WATCHLIST'
  | 'BOT_STOPPED'
  | 'ENGINE_RESET'
  | 'TAKE_PROFIT_HALF'
  | 'ADX_WEAKENING'
  | 'VOLUME_DRYING';

export interface ExitSignal {
  id: string;
  tradeId: string;
  stock: string;
  tradeDirection: 'BUY' | 'SELL';
  signalType: 'EXIT';
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  target: number;
  trailingStop?: number;
  pnl: number;
  pnlPercent: number;
  exitReason: ExitReason;
  exitDescription: string;
  urgency: 'IMMEDIATE' | 'WARNING' | 'WATCH';
  timestamp: number;
  indicators: Indicators;
}

export interface Signal {
  id: string;
  stock: string;
  signalType: 'BUY' | 'SELL';
  entryPrice: number;
  stopLoss: number;
  target: number;
  indicators: Indicators;
  timeframe: string;
  timestamp: number;
  signalStrength: SignalStrength;
  strength?: SignalStrength;
  conditionsPassed?: string[];
  conditionsFailed?: string[];
  /** Whether this signal is strong enough to open a trade (4/6+ conditions met) */
  shouldOpenTrade?: boolean;
}

export interface Trade {
  id: string;
  stock: string;
  signalType: 'BUY' | 'SELL';
  entryPrice: number;
  stopLoss: number;
  target: number;
  quantity: number;
  status: 'OPEN' | 'CLOSED' | 'CANCELLED';
  exitPrice?: number;
  pnl?: number;
  pnlPercent?: number;
  entryTime: number;
  exitTime?: number;
  exitReason?: string;
  trailingStop?: number;
}

export interface BotConfig {
  capital: number;
  riskPerTrade: number;
  timeframe: string;
  dailyLossLimit: number;
  maxOpenTrades: number;
  targetRatio: number;
  squareOffTime: string;
  watchlist: string[];
}

export interface DailyStats {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  totalPnl: number;
  dailyPnl: number;
  maxDrawdown: number;
}

export interface BotLogEntry {
  id: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SIGNAL' | 'TRADE';
  message: string;
  data?: string;
  timestamp: number;
}

export interface StockQuoteWithIndicators {
  symbol: string;
  price: number;
  indicators: Indicators | null;
  recentCloses?: number[];
  signalType?: 'BUY' | 'SELL';
  signalStrength?: SignalStrength;
  /** Whether this signal is strong enough to open a trade (4/6+ conditions met) */
  shouldOpenTrade?: boolean;
  /** Current exit signal for this stock (if any active trade) */
  exitSignal?: ExitSignal | null;
  /** Active trade for this stock (if any) */
  activeTrade?: Trade | null;
}

export type MarketStatus = 'PRE_MARKET' | 'OPEN' | 'CLOSED';

export interface ScanResult {
  symbol: string;
  signal: Signal | null;
  exitSignal: ExitSignal | null;
  buyConditions: string[];
  sellConditions: string[];
  reason: string;
}

export interface BotState {
  isRunning: boolean;
  config: BotConfig;
  activeTrades: Trade[];
  recentSignals: Signal[];
  recentExitSignals: ExitSignal[];
  dailyStats: DailyStats;
  stockQuotes: StockQuoteWithIndicators[];
  logs: BotLogEntry[];
  isConnected: boolean;
  liveDataEnabled: boolean;
  quotes: StockQuote[];
  closedTrades: Trade[];
  marketStatus: MarketStatus;
  scanResults: ScanResult[];
  lastScanTime: number;
  scanCycleSeconds: number;
}

interface TradingStore extends BotState {
  setBotState: (state: Partial<BotState>) => void;
  setConnected: (connected: boolean) => void;
  setQuotes: (quotes: StockQuote[]) => void;
  addSignal: (signal: Signal) => void;
  addTrade: (trade: Trade) => void;
  updateTrade: (trade: Trade) => void;
  addLog: (log: BotLogEntry) => void;
  reset: () => void;
}

const initialState: BotState = {
  isRunning: false,
  config: {
    capital: 10000,
    riskPerTrade: 1.0,
    timeframe: '5m',
    dailyLossLimit: 3.0,
    maxOpenTrades: 5,
    targetRatio: 2.0,
    squareOffTime: '15:15',
    watchlist: ['RELIANCE', 'SBIN', 'TATASTEEL', 'HDFCBANK', 'INFY', 'ICICIBANK', 'TCS', 'WIPRO', 'AXISBANK', 'ADANIENT'],
  },
  activeTrades: [],
  recentSignals: [],
  recentExitSignals: [],
  dailyStats: {
    totalTrades: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    totalPnl: 0,
    dailyPnl: 0,
    maxDrawdown: 0,
  },
  stockQuotes: [],
  logs: [],
  isConnected: true,
  liveDataEnabled: true,
  quotes: [],
  closedTrades: [],
  marketStatus: 'CLOSED' as MarketStatus,
  scanResults: [],
  lastScanTime: 0,
  scanCycleSeconds: 15,
};

export const useTradingStore = create<TradingStore>((set) => ({
  ...initialState,
  setBotState: (state) => set((prev) => ({ ...prev, ...state })),
  setConnected: (connected) => set({ isConnected: connected }),
  setQuotes: (quotes) => set({ quotes }),
  addSignal: (signal) => set((prev) => ({
    recentSignals: [signal, ...prev.recentSignals].slice(0, 50),
  })),
  addTrade: (trade) => set((prev) => ({
    activeTrades: [...prev.activeTrades, trade],
  })),
  updateTrade: (trade) => set((prev) => ({
    activeTrades: prev.activeTrades.filter((t) => t.id !== trade.id),
    closedTrades: [trade, ...prev.closedTrades].slice(0, 50),
  })),
  addLog: (log) => set((prev) => ({
    logs: [log, ...prev.logs].slice(0, 200),
  })),
  reset: () => set(initialState),
}));
