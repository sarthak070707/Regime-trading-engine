// ============================================================
// RISK ENGINE — Position Sizing, Stop Loss, Risk Management
// ============================================================
// Separated from the main engine for clean domain boundaries.
// Handles all risk calculations: position sizing, SL, trailing,
// daily loss limits, and statistics.
// ============================================================

import type { Trade, BotConfig, DailyStats } from '../types';

export class RiskEngine {
  private config: BotConfig;
  private dailyPnl: number = 0;
  private peakPnl: number = 0;
  private maxDrawdown: number = 0;
  private totalPnl: number = 0;
  private totalTrades: number = 0;
  private wins: number = 0;
  private losses: number = 0;

  constructor(config: BotConfig) {
    this.config = config;
  }

  updateConfig(config: BotConfig) {
    this.config = config;
  }

  // ============================================================
  // Risk Checks
  // ============================================================

  /** Has the daily loss limit been exceeded? */
  isDailyLossExceeded(): boolean {
    return this.dailyPnl <= -(this.config.capital * this.config.dailyLossLimit) / 100;
  }

  /** Can we open a new trade? */
  canOpenTrade(activeTrades: Trade[]): boolean {
    return activeTrades.length < this.config.maxOpenTrades;
  }

  /** Do we already have an open trade for this stock? */
  hasOpenTradeForStock(stock: string, activeTrades: Trade[]): boolean {
    return activeTrades.some(t => t.stock === stock && t.status === 'OPEN');
  }

  /** Is it square-off time? */
  isSquareOffTime(): boolean {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const ist = new Date(now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000);
    const [sqHours, sqMinutes] = this.config.squareOffTime.split(':').map(Number);
    const istTotalMinutes = ist.getHours() * 60 + ist.getMinutes();
    return istTotalMinutes >= sqHours * 60 + sqMinutes;
  }

  // ============================================================
  // Position Sizing
  // ============================================================

  /**
   * Calculate position size based on risk per trade.
   * Risk = (capital * riskPerTrade%) / |entry - stopLoss|
   */
  calculatePositionSize(entryPrice: number, stopLoss: number): number {
    const riskAmount = (this.config.capital * this.config.riskPerTrade) / 100;
    const riskPerShare = Math.abs(entryPrice - stopLoss);
    if (riskPerShare === 0) return 0;
    const quantity = Math.floor(riskAmount / riskPerShare);
    const maxQuantity = Math.floor(this.config.capital / entryPrice);
    return Math.min(quantity, maxQuantity);
  }

  // ============================================================
  // Stop Loss & Trailing
  // ============================================================

  isStopLossHit(trade: Trade, currentPrice: number): boolean {
    return trade.signalType === 'BUY' ? currentPrice <= trade.stopLoss : currentPrice >= trade.stopLoss;
  }

  isTargetHit(trade: Trade, currentPrice: number): boolean {
    return trade.signalType === 'BUY' ? currentPrice >= trade.target : currentPrice <= trade.target;
  }

  /**
   * Calculate trailing stop — 1% trail for both BUY and SELL.
   * Only moves in favorable direction, never reverses.
   */
  calculateTrailingStop(trade: Trade, currentPrice: number): number {
    if (trade.signalType === 'BUY') {
      const newTrailingStop = currentPrice * 0.99;
      const currentStop = trade.trailingStop || trade.stopLoss;
      return Math.max(currentStop, newTrailingStop);
    } else {
      const newTrailingStop = currentPrice * 1.01;
      const currentStop = trade.trailingStop || trade.stopLoss;
      return Math.min(currentStop, newTrailingStop);
    }
  }

  isTrailingStopHit(trade: Trade, currentPrice: number): boolean {
    if (!trade.trailingStop) return false;
    return trade.signalType === 'BUY' ? currentPrice <= trade.trailingStop : currentPrice >= trade.trailingStop;
  }

  // ============================================================
  // P&L Calculations
  // ============================================================

  calculatePnL(trade: Trade, exitPrice: number): { pnl: number; pnlPercent: number } {
    const pnl = trade.signalType === 'BUY'
      ? (exitPrice - trade.entryPrice) * trade.quantity
      : (trade.entryPrice - exitPrice) * trade.quantity;
    const pnlPercent = trade.signalType === 'BUY'
      ? ((exitPrice - trade.entryPrice) / trade.entryPrice) * 100
      : ((trade.entryPrice - exitPrice) / trade.entryPrice) * 100;
    return { pnl: Math.round(pnl * 100) / 100, pnlPercent: Math.round(pnlPercent * 100) / 100 };
  }

  recordTradeResult(pnl: number) {
    this.dailyPnl += pnl;
    this.totalPnl += pnl;
    this.totalTrades++;
    if (pnl > 0) this.wins++; else this.losses++;
    if (this.totalPnl > this.peakPnl) this.peakPnl = this.totalPnl;
    const drawdown = this.peakPnl - this.totalPnl;
    if (drawdown > this.maxDrawdown) this.maxDrawdown = drawdown;
  }

  getDailyStats(): DailyStats {
    return {
      totalTrades: this.totalTrades,
      wins: this.wins,
      losses: this.losses,
      winRate: this.totalTrades > 0 ? Math.round((this.wins / this.totalTrades) * 10000) / 100 : 0,
      totalPnl: Math.round(this.totalPnl * 100) / 100,
      dailyPnl: Math.round(this.dailyPnl * 100) / 100,
      maxDrawdown: Math.round(this.maxDrawdown * 100) / 100,
    };
  }

  resetDaily() {
    this.dailyPnl = 0;
  }
}
