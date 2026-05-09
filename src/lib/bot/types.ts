// ============================================================
// SHARED TYPES — Intraday Trading Bot
// ============================================================
// Domain-organized: types are the contract between engines
// ============================================================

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
  /** Average True Range (14-period) */
  atr: number;
  /** VWAP (Volume Weighted Average Price) */
  vwap: number;
}

export type SignalStrength = 'STRONG' | 'MODERATE' | 'WEAK';

export type MarketStatus = 'PRE_MARKET' | 'OPEN' | 'CLOSED';

// ============================================================
// REGIME ENGINE TYPES
// ============================================================

/**
 * Market Regime States — describes market QUALITY, not direction.
 *
 * TRENDING          — All filters pass, clear directional move
 * CHOPPY            — ADX too low, sideways garbage
 * LOW_VOLATILITY    — ATR too low, dead stock
 * OPENING_VOLATILITY — Before 9:30 IST, chaotic open
 * LUNCH_SESSION     — 12:00-13:30 IST, momentum dies
 * OVEREXTENDED      — Price too far from VWAP, chasing
 */
export type RegimeState =
  | 'TRENDING'
  | 'CHOPPY'
  | 'LOW_VOLATILITY'
  | 'OPENING_VOLATILITY'
  | 'LUNCH_SESSION'
  | 'OVEREXTENDED';

/** Result of a single regime filter check */
export interface RegimeFilterResult {
  passed: boolean;
  reason: string;
  /** Filter name for debug display */
  filter: string;
  /** Numeric value for debug display */
  value?: number;
  /** Threshold used */
  threshold?: number;
}

/** Complete regime evaluation for a stock */
export interface RegimeInfo {
  /** Overall regime state (market quality) */
  regime: RegimeState;
  /** Whether the regime allows trading — AUTHORITATIVE HARD BLOCK */
  canTrade: boolean;
  /** Individual filter results for debug transparency */
  filters: RegimeFilterResult[];
  /** Opening range for the day */
  openingRange: {
    high: number;
    low: number;
    range: number;
    ready: boolean;  // true after 9:30 IST
  } | null;
  /** Current market session */
  session: MarketSession;
  /** Market quality score (0-100) */
  qualityScore: number;
  /** Human-readable summary */
  summary: string;
  /** Which specific filter blocked the trade (null if all passed) */
  blockingFilter: string | null;
}

/** Market session within the day */
export type MarketSession =
  | 'PRE_MARKET'      // Before 9:15
  | 'OPENING_RANGE'   // 9:15 - 9:30 (building opening range)
  | 'MORNING'         // 9:30 - 12:00 (prime trading)
  | 'LUNCH'           // 12:00 - 13:30 (no-trade zone)
  | 'AFTERNOON'       // 13:30 - 14:45 (second session)
  | 'CLOSING'         // 14:45 - 15:15 (square-off)
  | 'CLOSED';         // After 15:15

// ============================================================
// SIGNAL TYPES
// ============================================================

export type SignalType = 'BUY' | 'SELL' | 'NEUTRAL';

export interface Signal {
  id: string;
  stock: string;
  signalType: SignalType;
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
  /** Regime info at time of signal */
  regimeInfo?: RegimeInfo | null;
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
  | 'VOLUME_DRYING'
  | 'LUNCH_SESSION'
  | 'REGIME_CHANGE';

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
  /** Regime info for this stock */
  regimeInfo?: RegimeInfo | null;
}

// ============================================================
// TRADE TYPES
// ============================================================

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

// ============================================================
// TRADE REJECTION LOGGING
// ============================================================

export type RejectionReason =
  | 'REGIME_BLOCKED'
  | 'SESSION_BLOCKED'
  | 'ADX_TOO_LOW'
  | 'ATR_TOO_LOW'
  | 'CANDLE_BODY_WEAK'
  | 'VWAP_OVEREXTENDED'
  | 'ORB_INSIDE_RANGE'
  | 'COOLDOWN_ACTIVE'
  | 'MAX_TRADES_REACHED'
  | 'DAILY_LOSS_EXCEEDED'
  | 'EXISTING_TRADE'
  | 'NEUTRAL_SIGNAL'
  | 'INSUFFICIENT_CONDITIONS'
  | 'POSITION_SIZE_ZERO';

export interface TradeRejection {
  id: string;
  stock: string;
  intendedDirection: 'BUY' | 'SELL';
  price: number;
  reason: RejectionReason;
  /** Human-readable explanation */
  description: string;
  /** Which regime filter blocked it (if any) */
  blockingFilter: string | null;
  /** Regime state at time of rejection */
  regimeState: RegimeState | null;
  /** Conditions that were met */
  conditionsMet: number;
  timestamp: number;
}

// ============================================================
// BOT CONFIG & STATE TYPES
// ============================================================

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
  level: 'INFO' | 'WARN' | 'ERROR' | 'SIGNAL' | 'TRADE' | 'REJECTION';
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
  lastSignalTimestamp: number;
  /** Opening range for the current day (set after 9:30 IST) */
  openingRange: { high: number; low: number; range: number; ready: boolean } | null;
  /** Today's date string (YYYY-MM-DD) for opening range reset */
  tradingDate: string;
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
  /** Trade rejections — shows WHY trades were blocked */
  tradeRejections: TradeRejection[];
}
