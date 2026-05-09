// ============================================================
// EXECUTION ENGINE — Trade Execution & Rejection Logging
// ============================================================
// Handles:
//   - Trade execution with all pre-flight checks
//   - Trade closing (manual, auto, stop-loss, target)
//   - Trade REJECTION logging (why trades were blocked)
//   - Position monitoring (SL/target/trailing checks)
//
// This engine is the ONLY place that creates or closes trades.
// It respects the Regime Engine's authority:
//   - If regime blocks → trade is REJECTED (not just skipped)
//   - Every rejection is logged with reason
// ============================================================

import type { Trade, Signal, BotConfig, TradeRejection, RejectionReason } from '../types';
import { RiskEngine } from './riskEngine';
import { isSessionTradable, getMarketSession } from './regimeEngine';

// Trade cooldown: how long before opening a NEW trade for the same stock (5 min)
const TRADE_COOLDOWN_MS = 5 * 60 * 1000;

export class ExecutionEngine {
  private config: BotConfig;
  private riskEngine: RiskEngine;
  private lastTradeTime: Map<string, number> = new Map();
  /** Rejected trades — for transparency and analytics */
  private tradeRejections: TradeRejection[] = [];

  constructor(config: BotConfig, riskEngine: RiskEngine) {
    this.config = config;
    this.riskEngine = riskEngine;
  }

  updateConfig(config: BotConfig) {
    this.config = config;
  }

  // ============================================================
  // TRADE EXECUTION — with comprehensive rejection logging
  // ============================================================

  /**
   * Try to execute a trade from a signal.
   * Returns the Trade if executed, or null if rejected.
   * EVERY rejection is logged with a reason.
   */
  tryExecuteTrade(
    signal: Signal,
    activeTrades: Trade[],
    addLog: (level: 'INFO' | 'WARN' | 'ERROR' | 'SIGNAL' | 'TRADE' | 'REJECTION', message: string) => void
  ): Trade | null {
    // ── Pre-flight checks with rejection logging ─────────────

    // 1. Check shouldOpenTrade flag
    if (!signal.shouldOpenTrade) {
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'INSUFFICIENT_CONDITIONS',
        `Only ${signal.conditionsPassed?.length || 0}/6 conditions met — need 4/6 for trade`,
        null, null, signal.conditionsPassed?.length || 0
      );
      return null;
    }

    // 2. Block NEUTRAL signals from becoming trades
    if (signal.signalType === 'NEUTRAL') {
      this.logRejection(
        signal.stock, 'BUY', signal.entryPrice,
        'NEUTRAL_SIGNAL',
        `Regime blocked — signal is NEUTRAL`,
        signal.regimeInfo?.blockingFilter || null,
        signal.regimeInfo?.regime || null,
        signal.conditionsPassed?.length || 0
      );
      addLog('REJECTION', `⛔ Trade rejected for ${signal.stock} — regime is NEUTRAL (${signal.regimeInfo?.blockingFilter || 'unknown'})`);
      return null;
    }

    // 3. Block trades during non-tradable sessions
    if (!isSessionTradable()) {
      const session = getMarketSession();
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'SESSION_BLOCKED',
        `Session is ${session} — no trading allowed`,
        'TIME_SESSION',
        session === 'LUNCH' ? 'LUNCH_SESSION' : 'OPENING_VOLATILITY',
        signal.conditionsPassed?.length || 0
      );
      addLog('REJECTION', `⛔ Trade rejected for ${signal.stock} — session ${session} not tradable`);
      return null;
    }

    // 4. Check trade cooldown (5 min)
    const lastTrade = this.lastTradeTime.get(signal.stock) || 0;
    if (Date.now() - lastTrade < TRADE_COOLDOWN_MS) {
      const remaining = Math.ceil((TRADE_COOLDOWN_MS - (Date.now() - lastTrade)) / 1000);
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'COOLDOWN_ACTIVE',
        `Trade cooldown active — ${remaining}s remaining`,
        null, null, signal.conditionsPassed?.length || 0
      );
      addLog('REJECTION', `⏳ Trade rejected for ${signal.stock} — cooldown (${remaining}s remaining)`);
      return null;
    }

    // 5. Check max open trades
    if (!this.riskEngine.canOpenTrade(activeTrades)) {
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'MAX_TRADES_REACHED',
        `Max open trades (${this.config.maxOpenTrades}) reached`,
        null, null, signal.conditionsPassed?.length || 0
      );
      addLog('REJECTION', `⛔ Trade rejected for ${signal.stock} — max trades (${this.config.maxOpenTrades}) reached`);
      return null;
    }

    // 6. Check existing trade for this stock
    if (this.riskEngine.hasOpenTradeForStock(signal.stock, activeTrades)) {
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'EXISTING_TRADE',
        `Already have open trade for ${signal.stock}`,
        null, null, signal.conditionsPassed?.length || 0
      );
      return null;
    }

    // 7. Check daily loss limit
    if (this.riskEngine.isDailyLossExceeded()) {
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'DAILY_LOSS_EXCEEDED',
        `Daily loss limit exceeded — no new trades`,
        null, null, signal.conditionsPassed?.length || 0
      );
      addLog('REJECTION', `⛔ Trade rejected for ${signal.stock} — daily loss limit exceeded`);
      return null;
    }

    // 8. Check regime block (redundant safety net)
    if (signal.regimeInfo && !signal.regimeInfo.canTrade) {
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'REGIME_BLOCKED',
        `Regime blocked: ${signal.regimeInfo.blockingFilter} — ${signal.regimeInfo.summary}`,
        signal.regimeInfo.blockingFilter,
        signal.regimeInfo.regime,
        signal.conditionsPassed?.length || 0
      );
      addLog('REJECTION', `⛔ Trade rejected for ${signal.stock} — regime ${signal.regimeInfo.regime} (${signal.regimeInfo.blockingFilter})`);
      return null;
    }

    // ── Calculate position size ───────────────────────────────
    const quantity = this.riskEngine.calculatePositionSize(signal.entryPrice, signal.stopLoss);
    if (quantity <= 0) {
      this.logRejection(
        signal.stock, signal.signalType as 'BUY' | 'SELL', signal.entryPrice,
        'POSITION_SIZE_ZERO',
        `Position size is 0 — risk per share exceeds risk budget`,
        null, null, signal.conditionsPassed?.length || 0
      );
      addLog('REJECTION', `⛔ Trade rejected for ${signal.stock} — position size 0`);
      return null;
    }

    // ── EXECUTE THE TRADE ─────────────────────────────────────
    const trade: Trade = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      stock: signal.stock,
      signalType: signal.signalType as 'BUY' | 'SELL',
      entryPrice: signal.entryPrice,
      stopLoss: signal.stopLoss,
      target: signal.target,
      quantity,
      status: 'OPEN',
      entryTime: Date.now(),
    };

    this.lastTradeTime.set(signal.stock, Date.now());

    const regimeLabel = signal.regimeInfo?.regime || '?';
    const qualityScore = signal.regimeInfo?.qualityScore ?? '?';
    addLog('TRADE', `📈 OPENED ${trade.signalType} [${signal.signalStrength}] ${trade.quantity} ${trade.stock} @ ₹${trade.entryPrice} | SL: ₹${trade.stopLoss} | TGT: ₹${trade.target} | Regime: ${regimeLabel} (score: ${qualityScore})`);

    return trade;
  }

  // ============================================================
  // TRADE CLOSING
  // ============================================================

  /**
   * Close a trade and record the result.
   * Returns the closed trade with P&L.
   */
  closeTrade(
    trade: Trade,
    exitPrice: number,
    reason: string,
    addLog: (level: 'INFO' | 'WARN' | 'ERROR' | 'SIGNAL' | 'TRADE' | 'REJECTION', message: string) => void
  ): Trade {
    const { pnl, pnlPercent } = this.riskEngine.calculatePnL(trade, exitPrice);

    trade.status = 'CLOSED';
    trade.exitPrice = Math.round(exitPrice * 100) / 100;
    trade.pnl = pnl;
    trade.pnlPercent = pnlPercent;
    trade.exitTime = Date.now();
    trade.exitReason = reason;

    this.riskEngine.recordTradeResult(pnl);

    // Reset trade cooldown so this stock can open a new trade sooner
    this.lastTradeTime.delete(trade.stock);

    const emoji = pnl >= 0 ? '💰' : '💸';
    addLog('TRADE', `${emoji} CLOSED ${trade.signalType} ${trade.stock} @ ₹${exitPrice} | P&L: ₹${pnl} (${pnlPercent}%) | Reason: ${reason}`);

    return trade;
  }

  // ============================================================
  // POSITION MONITORING
  // ============================================================

  /**
   * Monitor a trade for SL/target/trailing stop hits.
   * Returns the reason if the trade should be closed, null otherwise.
   */
  monitorTrade(trade: Trade, currentPrice: number): string | null {
    // Update trailing stop
    trade.trailingStop = this.riskEngine.calculateTrailingStop(trade, currentPrice);

    if (this.riskEngine.isStopLossHit(trade, currentPrice)) return 'STOP_LOSS_HIT';
    if (this.riskEngine.isTargetHit(trade, currentPrice)) return 'TARGET_HIT';
    if (this.riskEngine.isTrailingStopHit(trade, currentPrice)) return 'TRAILING_STOP';

    return null;
  }

  // ============================================================
  // TRADE REJECTION LOGGING
  // ============================================================

  private logRejection(
    stock: string,
    intendedDirection: 'BUY' | 'SELL',
    price: number,
    reason: RejectionReason,
    description: string,
    blockingFilter: string | null,
    regimeState: string | null,
    conditionsMet: number
  ) {
    const rejection: TradeRejection = {
      id: `rej-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      stock,
      intendedDirection,
      price,
      reason,
      description,
      blockingFilter,
      regimeState: regimeState as TradeRejection['regimeState'],
      conditionsMet,
      timestamp: Date.now(),
    };

    this.tradeRejections.unshift(rejection);
    if (this.tradeRejections.length > 100) this.tradeRejections.pop();
  }

  /** Get recent trade rejections for analytics and display */
  getTradeRejections(): TradeRejection[] {
    return this.tradeRejections.slice(0, 50);
  }

  /** Clear cooldown for a stock (e.g., after a trade is closed) */
  clearCooldown(stock: string) {
    this.lastTradeTime.delete(stock);
  }

  /** Check if a stock is in trade cooldown */
  isInCooldown(stock: string): boolean {
    const lastTrade = this.lastTradeTime.get(stock) || 0;
    return Date.now() - lastTrade < TRADE_COOLDOWN_MS;
  }

  /** Get cooldown remaining in seconds */
  getCooldownRemaining(stock: string): number {
    const lastTrade = this.lastTradeTime.get(stock) || 0;
    const remaining = TRADE_COOLDOWN_MS - (Date.now() - lastTrade);
    return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
  }
}
