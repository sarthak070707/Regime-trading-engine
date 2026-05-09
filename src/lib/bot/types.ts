// Shared types for the trading bot

export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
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

export type MarketStatus = 'PRE_MARKET' | 'OPEN' | 'CLOSED';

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
  conditionsPassed?: string[];
  conditionsFailed?: string[];
  /** Whether this signal is strong enough to open a trade (4/6+ conditions met) */
  shouldOpenTrade?: boolean;
}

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
  /** The original trade direction (BUY or SELL) */
  tradeDirection: 'BUY' | 'SELL';
  /** EXIT means close this trade now */
  signalType: 'EXIT';
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  target: number;
  trailingStop?: number;
  pnl: number;
  pnlPercent: number;
  exitReason: ExitReason;
  /** Human-readable explanation of WHY to exit */
  exitDescription: string;
  /** Urgency: IMMEDIATE = exit now, WARNING = consider exiting, WATCH = monitor closely */
  urgency: 'IMMEDIATE' | 'WARNING' | 'WATCH';
  timestamp: number;
  indicators: Indicators;
}

export interface ScanResult {
  symbol: string;
  signal: Signal | null;
  exitSignal: ExitSignal | null;
  buyConditions: string[];
  sellConditions: string[];
  reason: string;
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

export interface StockState {
  symbol: string;
  candles: Candle[];
  indicators: Indicators | null;
  currentPrice: number;
  lastSignal: Signal | null;
  lastSignalTimestamp: number; // timestamp when last signal was generated (for cooldown)
}

export interface BotStateResponse {
  isRunning: boolean;
  config: BotConfig;
  activeTrades: Trade[];
  recentSignals: Signal[];
  dailyStats: DailyStats;
  stockQuotes: { symbol: string; price: number; indicators: Indicators | null }[];
  quotes: StockQuote[];
  closedTrades: Trade[];
  logs: BotLogEntry[];
  isConnected: boolean;
  liveDataEnabled: boolean;
  marketStatus: MarketStatus;
  lastScanResults: ScanResult[];
}
