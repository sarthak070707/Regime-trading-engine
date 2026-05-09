'use client';

import { useTradingStore } from '@/lib/trading-store';
import { useTradingBot } from '@/hooks/use-trading-bot';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Activity, X, ArrowUpRight, ArrowDownRight, Clock, Target, ShieldAlert, AlertTriangle, Eye, Zap, LogOut, Timer, TrendingUp, TrendingDown, Shield } from 'lucide-react';
import type { Trade, ExitSignal } from '@/lib/trading-store';

function getTimeInTrade(entryTime: number): string {
  const diff = Date.now() - entryTime;
  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) return `${hrs}h ${remMins}m`;
  return `${mins}m`;
}

function getMinutesToSquareOff(): number {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000);
  const istTotalMinutes = ist.getHours() * 60 + ist.getMinutes();
  const squareOffMinutes = 15 * 60 + 15; // 15:15 IST
  return squareOffMinutes - istTotalMinutes;
}

function RRProgressBar({ entry, sl, target, current, isBuy }: { entry: number; sl: number; target: number; current: number; isBuy: boolean }) {
  const risk = Math.abs(entry - sl);
  const reward = Math.abs(target - entry);
  if (risk === 0) return null;

  let progress = 0;
  if (isBuy) {
    progress = current >= target ? 100 : current <= sl ? 0 : ((current - entry) / (target - entry)) * 100;
  } else {
    progress = current <= target ? 100 : current >= sl ? 0 : ((entry - current) / (entry - target)) * 100;
  }
  progress = Math.max(0, Math.min(100, progress));

  // Determine R multiple color
  const rMultiple = risk > 0 ? (isBuy ? (current - entry) / risk : (entry - current) / risk) : 0;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-red-500">SL ₹{sl.toFixed(2)}</span>
        <span className="font-medium flex items-center gap-1">
          {rMultiple >= 2 ? '🟢' : rMultiple >= 1 ? '🟡' : '⚪'}
          {rMultiple.toFixed(1)}R {progress.toFixed(0)}% to target
        </span>
        <span className="text-emerald-600">TGT ₹{target.toFixed(2)}</span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden relative">
        {/* Breakeven marker */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-amber-500/60 z-10"
          style={{ left: '50%' }}
          title="Breakeven (1R)"
        />
        <div
          className={`h-full rounded-full transition-all duration-500 ${progress >= 100 ? 'bg-emerald-500' : progress >= 50 ? 'bg-amber-500' : 'bg-sky-500'}`}
          style={{ width: `${progress}%` }}
        />
      </div>
      {/* Level markers */}
      <div className="flex justify-between text-[9px] text-muted-foreground">
        <span>-1R</span>
        <span className="text-amber-600">0R (BE)</span>
        <span>+1R</span>
        <span className="text-emerald-600">+2R</span>
      </div>
    </div>
  );
}

// Exit Alert Banner - shows why to exit and how urgent it is
function ExitAlertBanner({ exitSignal, onClose }: { exitSignal: ExitSignal; onClose: () => void }) {
  const urgencyConfig = {
    IMMEDIATE: { color: 'text-red-700', bg: 'bg-red-500/10 border-red-500/30', icon: AlertTriangle, label: '🚨 EXIT NOW', pulse: true },
    WARNING: { color: 'text-amber-700', bg: 'bg-amber-500/10 border-amber-500/30', icon: AlertTriangle, label: '⚠️ CONSIDER EXIT', pulse: false },
    WATCH: { color: 'text-sky-700', bg: 'bg-sky-500/10 border-sky-500/30', icon: Eye, label: '👁️ MONITOR', pulse: false },
  };

  const config = urgencyConfig[exitSignal.urgency];
  const Icon = config.icon;

  const exitReasonLabels: Record<string, string> = {
    STOP_LOSS_HIT: 'Stop Loss Hit',
    TARGET_HIT: 'Target Reached!',
    TRAILING_STOP: 'Trailing Stop Hit',
    SIGNAL_REVERSAL: 'Signal Reversal',
    RSI_OVERBOUGHT: 'RSI Overbought',
    RSI_OVERSOLD: 'RSI Oversold',
    EMA_CROSSOVER: 'EMA Crossover',
    TAKE_PROFIT_HALF: '1:1 R:R — Book Partial',
    ADX_WEAKENING: 'Trend Weakening',
    VOLUME_DRYING: 'Volume Declining',
    MARKET_CLOSE: 'Market Closing Soon',
    LUNCH_SESSION: 'Lunch Session',
    REGIME_CHANGE: 'Regime Changed',
  };

  return (
    <div className={`p-2.5 rounded-md border ${config.bg} ${config.pulse ? 'animate-pulse' : ''}`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <Icon className={`h-4 w-4 ${config.color}`} />
          <span className={`text-xs font-bold ${config.color}`}>{config.label}</span>
          <Badge variant="outline" className={`text-[9px] px-1 py-0 h-4 ${config.bg} ${config.color}`}>
            {exitReasonLabels[exitSignal.exitReason] || exitSignal.exitReason}
          </Badge>
        </div>
        <Button
          size="sm"
          variant="destructive"
          className="h-7 px-3 text-[11px] gap-1 font-bold shrink-0"
          onClick={onClose}
        >
          <LogOut className="h-3 w-3" />
          EXIT NOW
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">
        {exitSignal.exitDescription.split(' | ')[0]}
      </p>
      {/* Quick P&L at exit */}
      <div className="flex items-center gap-3 mt-1.5 pt-1.5 border-t border-border/20 text-[11px]">
        <span>P&L at exit: <span className={exitSignal.pnl >= 0 ? 'text-emerald-600 font-bold' : 'text-red-500 font-bold'}>
          {exitSignal.pnl >= 0 ? '+' : ''}₹{exitSignal.pnl.toFixed(2)} ({exitSignal.pnlPercent.toFixed(2)}%)
        </span></span>
      </div>
    </div>
  );
}

// Exit Strategy Guide - always visible, shows ALL exit conditions
function ExitStrategyGuide({ trade, currentPrice }: { trade: Trade; currentPrice: number }) {
  const isBuy = trade.signalType === 'BUY';
  const risk = Math.abs(trade.entryPrice - trade.stopLoss);
  const riskMultiple = risk > 0
    ? (isBuy ? (currentPrice - trade.entryPrice) / risk : (trade.entryPrice - currentPrice) / risk)
    : 0;
  const minutesToSquareOff = getMinutesToSquareOff();

  // Calculate distance to each exit level as percentage
  const slDistance = isBuy
    ? ((trade.stopLoss - currentPrice) / currentPrice) * 100
    : ((currentPrice - trade.stopLoss) / currentPrice) * 100;
  const tgtDistance = isBuy
    ? ((trade.target - currentPrice) / currentPrice) * 100
    : ((currentPrice - trade.target) / currentPrice) * 100;
  const trailDistance = trade.trailingStop
    ? (isBuy
        ? ((trade.trailingStop - currentPrice) / currentPrice) * 100
        : ((currentPrice - trade.trailingStop) / currentPrice) * 100)
    : null;

  return (
    <div className="mt-2 pt-2 border-t border-border/30">
      <div className="flex items-center gap-1.5 mb-2">
        <Shield className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Exit Strategy</span>
      </div>

      {/* Exit levels as a visual scale */}
      <div className="space-y-1.5">
        {/* Stop Loss */}
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
          <div className="flex-1 flex items-center justify-between">
            <span className="text-[11px] text-red-600 font-medium">Stop Loss</span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground">{slDistance.toFixed(1)}% away</span>
              <span className="text-[11px] font-mono font-medium text-red-600">₹{trade.stopLoss.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Trailing Stop */}
        {trade.trailingStop && trailDistance !== null && (
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
            <div className="flex-1 flex items-center justify-between">
              <span className="text-[11px] text-amber-600 font-medium">Trailing Stop</span>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground">{Math.abs(trailDistance).toFixed(1)}% away</span>
                <span className="text-[11px] font-mono font-medium text-amber-600">₹{trade.trailingStop.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Breakeven */}
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full shrink-0 ${riskMultiple >= 0 ? 'bg-amber-400' : 'bg-muted-foreground/30'}`} />
          <div className="flex-1 flex items-center justify-between">
            <span className="text-[11px] text-amber-500 font-medium">Breakeven</span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground">
                {riskMultiple >= 0 ? '✓ Passed' : `${(Math.abs(riskMultiple) * 100).toFixed(1)}% to go`}
              </span>
              <span className="text-[11px] font-mono font-medium text-amber-500">₹{trade.entryPrice.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Target */}
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          <div className="flex-1 flex items-center justify-between">
            <span className="text-[11px] text-emerald-600 font-medium">Target (2R)</span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground">{Math.abs(tgtDistance).toFixed(1)}% away</span>
              <span className="text-[11px] font-mono font-medium text-emerald-600">₹{trade.target.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Technical Exit Triggers */}
      <div className="mt-2 pt-1.5 border-t border-border/20">
        <div className="flex items-center gap-1 mb-1">
          <Zap className="h-3 w-3 text-muted-foreground" />
          <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Auto-Exit Triggers</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <div className="flex items-center gap-1 text-[10px]">
            <TrendingDown className="h-2.5 w-2.5 text-red-400" />
            <span className="text-muted-foreground">EMA bearish cross</span>
          </div>
          <div className="flex items-center gap-1 text-[10px]">
            <TrendingUp className="h-2.5 w-2.5 text-red-400" />
            <span className="text-muted-foreground">EMA bullish cross</span>
          </div>
          <div className="flex items-center gap-1 text-[10px]">
            <AlertTriangle className="h-2.5 w-2.5 text-amber-400" />
            <span className="text-muted-foreground">RSI {'>'}75 / {'<'}25</span>
          </div>
          <div className="flex items-center gap-1 text-[10px]">
            <Eye className="h-2.5 w-2.5 text-sky-400" />
            <span className="text-muted-foreground">Signal reversal</span>
          </div>
        </div>
      </div>

      {/* Time-based warning */}
      {minutesToSquareOff > 0 && minutesToSquareOff <= 60 && (
        <div className={`mt-2 pt-1.5 border-t border-border/20 flex items-center gap-1.5 ${
          minutesToSquareOff <= 15 ? 'text-red-600' : minutesToSquareOff <= 30 ? 'text-amber-600' : 'text-muted-foreground'
        }`}>
          <Timer className="h-3 w-3" />
          <span className="text-[10px] font-medium">
            Square-off in {minutesToSquareOff} min (15:15 IST)
          </span>
        </div>
      )}
    </div>
  );
}

function ActiveTradeCard({ trade }: { trade: Trade }) {
  const { closeTrade } = useTradingBot();
  const { quotes, stockQuotes } = useTradingStore();
  const isBuy = trade.signalType === 'BUY';

  const currentQuote = quotes.find(q => q.symbol === trade.stock);
  const currentPrice = currentQuote?.price || trade.entryPrice;
  const stockData = stockQuotes.find(s => s.symbol === trade.stock);
  const exitSignal = stockData?.exitSignal || null;

  // Calculate unrealized P&L
  const unrealizedPnl = isBuy
    ? (currentPrice - trade.entryPrice) * trade.quantity
    : (trade.entryPrice - currentPrice) * trade.quantity;
  const unrealizedPnlPct = trade.entryPrice > 0
    ? ((currentPrice - trade.entryPrice) / trade.entryPrice) * 100 * (isBuy ? 1 : -1)
    : 0;

  const riskReward = Math.abs(trade.target - trade.entryPrice) / Math.abs(trade.entryPrice - trade.stopLoss);
  const timeInTrade = getTimeInTrade(trade.entryTime);

  const isProfit = unrealizedPnl >= 0;

  // Risk multiple (how many R's in profit)
  const risk = Math.abs(trade.entryPrice - trade.stopLoss);
  const riskMultiple = risk > 0
    ? (isBuy ? (currentPrice - trade.entryPrice) / risk : (trade.entryPrice - currentPrice) / risk)
    : 0;

  const minutesToSquareOff = getMinutesToSquareOff();

  return (
    <div className={`p-3 rounded-lg border transition-colors ${
      exitSignal?.urgency === 'IMMEDIATE'
        ? 'border-red-500/40 bg-red-500/5 ring-1 ring-red-500/20'
        : exitSignal?.urgency === 'WARNING'
          ? 'border-amber-500/30 bg-amber-500/5'
          : isProfit ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-red-500/20 bg-red-500/5'
    }`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-md ${isBuy ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
            {isBuy ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm">{trade.stock}</span>
              <Badge variant={isBuy ? 'default' : 'destructive'} className="text-[10px] px-1.5 py-0 h-4">
                {trade.signalType}
              </Badge>
              {/* Risk Multiple Badge */}
              <Badge
                variant="outline"
                className={`text-[10px] px-1.5 py-0 h-4 ${
                  riskMultiple >= 2 ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30' :
                  riskMultiple >= 1 ? 'bg-amber-500/15 text-amber-600 border-amber-500/30' :
                  riskMultiple >= 0 ? 'bg-muted/50 text-muted-foreground' :
                  'bg-red-500/10 text-red-500 border-red-500/20'
                }`}
              >
                {riskMultiple >= 2 ? '🟢' : riskMultiple >= 1 ? '🟡' : riskMultiple >= 0 ? '⚪' : '🔴'} {riskMultiple.toFixed(1)}R
              </Badge>
              {/* Time to square-off badge */}
              {minutesToSquareOff > 0 && minutesToSquareOff <= 30 && (
                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 ${
                  minutesToSquareOff <= 15
                    ? 'bg-red-500/15 text-red-600 border-red-500/30 animate-pulse'
                    : 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                }`}>
                  <Timer className="h-2.5 w-2.5 mr-0.5" />
                  {minutesToSquareOff}m
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
              <span className="flex items-center gap-0.5"><Clock className="h-2.5 w-2.5" />{timeInTrade}</span>
              <span>Qty: {trade.quantity}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <p className={`font-mono font-bold text-sm ${isProfit ? 'text-emerald-600' : 'text-red-500'}`}>
              {isProfit ? '+' : ''}₹{unrealizedPnl.toFixed(2)}
            </p>
            <p className={`text-[11px] font-mono ${isProfit ? 'text-emerald-600' : 'text-red-500'}`}>
              {unrealizedPnlPct >= 0 ? '+' : ''}{unrealizedPnlPct.toFixed(2)}%
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0 text-destructive hover:text-destructive shrink-0"
            onClick={() => closeTrade(trade.id)}
            title="Close trade manually"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* EXIT SIGNAL ALERT — The key feature */}
      {exitSignal && (
        <div className="mb-2">
          <ExitAlertBanner
            exitSignal={exitSignal}
            onClose={() => closeTrade(trade.id)}
          />
        </div>
      )}

      {/* Entry / SL / Target / Trail / LTP */}
      <div className="grid grid-cols-5 gap-1.5 text-xs mb-2">
        <div>
          <p className="text-[10px] text-muted-foreground">Entry</p>
          <p className="font-mono font-medium text-[11px]">₹{trade.entryPrice.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Stop Loss</p>
          <p className="font-mono font-medium text-[11px] text-red-500">₹{trade.stopLoss.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Target</p>
          <p className="font-mono font-medium text-[11px] text-emerald-600">₹{trade.target.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Trail SL</p>
          <p className={`font-mono font-medium text-[11px] ${trade.trailingStop ? 'text-amber-600' : 'text-muted-foreground'}`}>
            {trade.trailingStop ? `₹${trade.trailingStop.toFixed(2)}` : '—'}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">LTP</p>
          <p className="font-mono font-bold text-[11px]">₹{currentPrice.toFixed(2)}</p>
        </div>
      </div>

      {/* R:R Progress Bar */}
      <div className="mb-1">
        <RRProgressBar
          entry={trade.entryPrice}
          sl={trade.stopLoss}
          target={trade.target}
          current={currentPrice}
          isBuy={isBuy}
        />
      </div>

      {/* Footer with R:R ratio */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
        <span className="flex items-center gap-1">
          <Target className="h-2.5 w-2.5" />
          R:R = 1:{riskReward.toFixed(1)}
        </span>
        {riskMultiple >= 0.5 && riskMultiple < 1 && (
          <span className="text-amber-600 text-[10px]">💡 Move SL to breakeven for risk-free trade</span>
        )}
        {riskMultiple >= 1 && riskMultiple < 2 && (
          <span className="text-emerald-600 text-[10px]">✅ Consider booking partial profits</span>
        )}
      </div>

      {/* Exit Strategy Guide - ALWAYS visible */}
      <ExitStrategyGuide trade={trade} currentPrice={currentPrice} />
    </div>
  );
}

export function ActiveTrades() {
  const { activeTrades, recentExitSignals } = useTradingStore();

  // Count active exit signals (only for currently open trades)
  const activeExitSignals = recentExitSignals.filter(
    es => activeTrades.some(t => t.id === es.tradeId)
  );
  const immediateExits = activeExitSignals.filter(es => es.urgency === 'IMMEDIATE').length;
  const warningExits = activeExitSignals.filter(es => es.urgency === 'WARNING').length;

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Active Trades
          </div>
          <div className="flex items-center gap-1.5">
            {immediateExits > 0 && (
              <Badge variant="destructive" className="text-[10px] px-1.5 gap-0.5 animate-pulse">
                <AlertTriangle className="h-2.5 w-2.5" />
                {immediateExits} EXIT
              </Badge>
            )}
            {warningExits > 0 && (
              <Badge variant="outline" className="text-[10px] px-1.5 gap-0.5 bg-amber-500/10 text-amber-600 border-amber-500/20">
                <AlertTriangle className="h-2.5 w-2.5" />
                {warningExits} warn
              </Badge>
            )}
            <Badge variant={activeTrades.length > 0 ? 'default' : 'secondary'} className="text-xs">
              {activeTrades.length} open
            </Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <ScrollArea className="h-[400px]">
          {activeTrades.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
              <Activity className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm font-medium">No active trades</p>
              <p className="text-xs mt-1">Trades will appear here when the bot executes them</p>
              <div className="mt-4 p-3 rounded-lg bg-muted/50 max-w-[250px] text-center">
                <p className="text-[11px] font-medium mb-1">How Exit Works:</p>
                <p className="text-[10px] text-muted-foreground leading-relaxed">
                  🚨 <strong>IMMEDIATE</strong> = Auto-exit (SL, Target, Trail)<br/>
                  ⚠️ <strong>WARNING</strong> = Consider exiting (RSI, EMA cross)<br/>
                  👁️ <strong>WATCH</strong> = Monitor closely (ADX, Volume)
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2 px-1">
              {activeTrades.map((trade) => (
                <ActiveTradeCard key={trade.id} trade={trade} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
