import type { Trade, BotConfig, DailyStats } from './types';

export class RiskManager {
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

  // Check if daily loss limit is reached
  isDailyLossExceeded(): boolean {
    const dailyLossLimit = (this.config.capital * this.config.dailyLossLimit) / 100;
    return this.dailyPnl <= -dailyLossLimit;
  }

  // Check if max open trades reached
  canOpenTrade(activeTrades: Trade[]): boolean {
    return activeTrades.length < this.config.maxOpenTrades;
  }

  // Check if stock already has an open trade
  hasOpenTradeForStock(stock: string, activeTrades: Trade[]): boolean {
    return activeTrades.some(t => t.stock === stock && t.status === 'OPEN');
  }

  // Calculate position size based on risk
  calculatePositionSize(entryPrice: number, stopLoss: number): number {
    const riskAmount = (this.config.capital * this.config.riskPerTrade) / 100;
    const riskPerShare = Math.abs(entryPrice - stopLoss);
    
    if (riskPerShare === 0) return 0;
    
    const quantity = Math.floor(riskAmount / riskPerShare);
    
    // Ensure we don't exceed capital
    const maxQuantity = Math.floor(this.config.capital / entryPrice);
    return Math.min(quantity, maxQuantity);
  }

  // Check stop loss hit
  isStopLossHit(trade: Trade, currentPrice: number): boolean {
    if (trade.signalType === 'BUY') {
      return currentPrice <= trade.stopLoss;
    } else {
      return currentPrice >= trade.stopLoss;
    }
  }

  // Check target hit
  isTargetHit(trade: Trade, currentPrice: number): boolean {
    if (trade.signalType === 'BUY') {
      return currentPrice >= trade.target;
    } else {
      return currentPrice <= trade.target;
    }
  }

  // Calculate trailing stop
  calculateTrailingStop(trade: Trade, currentPrice: number): number {
    if (trade.signalType === 'BUY') {
      // Move stop loss up to protect profits
      const newTrailingStop = currentPrice * 0.995; // 0.5% trailing
      const currentStop = trade.trailingStop || trade.stopLoss;
      return Math.max(currentStop, newTrailingStop);
    } else {
      // Move stop loss down for short positions
      const newTrailingStop = currentPrice * 1.005;
      const currentStop = trade.trailingStop || trade.stopLoss;
      return Math.min(currentStop, newTrailingStop);
    }
  }

  // Check if trailing stop is hit
  isTrailingStopHit(trade: Trade, currentPrice: number): boolean {
    if (!trade.trailingStop) return false;
    
    if (trade.signalType === 'BUY') {
      return currentPrice <= trade.trailingStop;
    } else {
      return currentPrice >= trade.trailingStop;
    }
  }

  // Check if it's market closing time (3:15 PM)
  isSquareOffTime(): boolean {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const [sqHours, sqMinutes] = this.config.squareOffTime.split(':').map(Number);
    return hours > sqHours || (hours === sqHours && minutes >= sqMinutes);
  }

  // Record trade result
  recordTradeResult(pnl: number) {
    this.dailyPnl += pnl;
    this.totalPnl += pnl;
    this.totalTrades++;
    
    if (pnl > 0) {
      this.wins++;
    } else {
      this.losses++;
    }

    // Update peak and drawdown
    if (this.totalPnl > this.peakPnl) {
      this.peakPnl = this.totalPnl;
    }
    const drawdown = this.peakPnl - this.totalPnl;
    if (drawdown > this.maxDrawdown) {
      this.maxDrawdown = drawdown;
    }
  }

  // Get daily stats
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

  // Reset daily stats (called at market open)
  resetDaily() {
    this.dailyPnl = 0;
  }

  // Calculate P&L for a trade
  calculatePnL(trade: Trade, exitPrice: number): { pnl: number; pnlPercent: number } {
    let pnl: number;
    if (trade.signalType === 'BUY') {
      pnl = (exitPrice - trade.entryPrice) * trade.quantity;
    } else {
      pnl = (trade.entryPrice - exitPrice) * trade.quantity;
    }
    
    const pnlPercent = trade.signalType === 'BUY'
      ? ((exitPrice - trade.entryPrice) / trade.entryPrice) * 100
      : ((trade.entryPrice - exitPrice) / trade.entryPrice) * 100;
    
    return {
      pnl: Math.round(pnl * 100) / 100,
      pnlPercent: Math.round(pnlPercent * 100) / 100,
    };
  }
}
