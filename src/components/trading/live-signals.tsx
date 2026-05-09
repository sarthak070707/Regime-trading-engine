'use client';

import { useTradingStore } from '@/lib/trading-store';
import { useTradingBot } from '@/hooks/use-trading-bot';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight, Zap, Crosshair, Target, Eye, LogOut, AlertTriangle, ShieldAlert, Clock } from 'lucide-react';
import type { Signal, SignalStrength, ExitSignal } from '@/lib/trading-store';

const strengthConfig: Record<SignalStrength, { label: string; color: string; bg: string; border: string }> = {
  STRONG: { label: 'STRONG', color: 'text-emerald-700', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30' },
  MODERATE: { label: 'MODERATE', color: 'text-amber-700', bg: 'bg-amber-500/15', border: 'border-amber-500/30' },
  WEAK: { label: 'WEAK', color: 'text-muted-foreground', bg: 'bg-muted/50', border: 'border-border/50' },
};

const urgencyConfig: Record<string, { label: string; color: string; bg: string; border: string; icon: typeof AlertTriangle }> = {
  IMMEDIATE: { label: 'EXIT NOW', color: 'text-red-700', bg: 'bg-red-500/15', border: 'border-red-500/30', icon: AlertTriangle },
  WARNING: { label: 'CONSIDER EXIT', color: 'text-amber-700', bg: 'bg-amber-500/15', border: 'border-amber-500/30', icon: ShieldAlert },
  WATCH: { label: 'MONITOR', color: 'text-sky-700', bg: 'bg-sky-500/15', border: 'border-sky-500/30', icon: Eye },
};

const exitReasonLabels: Record<string, string> = {
  STOP_LOSS_HIT: 'Stop Loss Hit',
  TARGET_HIT: 'Target Reached',
  TRAILING_STOP: 'Trailing Stop Hit',
  SIGNAL_REVERSAL: 'Signal Reversal',
  RSI_OVERBOUGHT: 'RSI Overbought',
  RSI_OVERSOLD: 'RSI Oversold',
  EMA_CROSSOVER: 'EMA Crossover',
  TAKE_PROFIT_HALF: '1:1 R:R — Book Partial',
  ADX_WEAKENING: 'Trend Weakening',
  VOLUME_DRYING: 'Volume Declining',
  OPPOSITE_SIGNAL: 'Opposite Signal',
  MARKET_CLOSE: 'Market Close',
  MANUAL_CLOSE: 'Manual Close',
  LUNCH_SESSION: 'Lunch Session',
  REGIME_CHANGE: 'Regime Change',
};

function RiskRewardBar({ entry, sl, target, isBuy }: { entry: number; sl: number; target: number; isBuy: boolean }) {
  const risk = Math.abs(entry - sl);
  const reward = Math.abs(target - entry);
  const ratio = risk > 0 ? (reward / risk) : 0;
  const total = risk + reward;
  const rewardPct = total > 0 ? (reward / total) * 100 : 50;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-red-500 font-medium">Risk: ₹{risk.toFixed(2)}</span>
        <span className="font-medium">R:R = 1:{ratio.toFixed(1)}</span>
        <span className="text-emerald-600 font-medium">Reward: ₹{reward.toFixed(2)}</span>
      </div>
      <div className="flex h-2 rounded-full overflow-hidden">
        <div className="bg-red-500/60 transition-all duration-300" style={{ width: `${100 - rewardPct}%` }} />
        <div className="bg-emerald-500/60 transition-all duration-300" style={{ width: `${rewardPct}%` }} />
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
        <span>SL ₹{sl.toFixed(2)}</span>
        <span>Entry ₹{entry.toFixed(2)}</span>
        <span>TGT ₹{target.toFixed(2)}</span>
      </div>
    </div>
  );
}

// Exit Signal Card
function ExitSignalCard({ exitSignal }: { exitSignal: ExitSignal }) {
  const { closeTrade } = useTradingBot();
  const isBuy = exitSignal.tradeDirection === 'BUY';
  const time = new Date(exitSignal.timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const uConfig = urgencyConfig[exitSignal.urgency] || urgencyConfig.WATCH;
  const UrgencyIcon = uConfig.icon;
  const isProfit = exitSignal.pnl >= 0;

  return (
    <div className={`p-3 rounded-lg border transition-colors ${
      exitSignal.urgency === 'IMMEDIATE'
        ? 'border-red-500/30 bg-red-500/5 hover:border-red-500/50'
        : exitSignal.urgency === 'WARNING'
          ? 'border-amber-500/25 bg-amber-500/5 hover:border-amber-500/45'
          : 'border-sky-500/20 bg-sky-500/5 hover:border-sky-500/40'
    }`}>
      {/* Header */}
      <div className="flex items-start gap-2 mb-2">
        <div className={`p-1.5 rounded-md shrink-0 ${
          exitSignal.urgency === 'IMMEDIATE' ? 'bg-red-100 text-red-700' :
          exitSignal.urgency === 'WARNING' ? 'bg-amber-100 text-amber-700' :
          'bg-sky-100 text-sky-700'
        }`}>
          <LogOut className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-sm">{exitSignal.stock}</span>
            <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4">
              EXIT {exitSignal.tradeDirection}
            </Badge>
            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 ${uConfig.bg} ${uConfig.color} ${uConfig.border}`}>
              <UrgencyIcon className="h-2.5 w-2.5 mr-0.5" />
              {uConfig.label}
            </Badge>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-muted/50 text-muted-foreground">
              {exitReasonLabels[exitSignal.exitReason] || exitSignal.exitReason}
            </Badge>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {time} · P&L: <span className={isProfit ? 'text-emerald-600 font-medium' : 'text-red-500 font-medium'}>
              {isProfit ? '+' : ''}₹{exitSignal.pnl.toFixed(2)} ({exitSignal.pnlPercent.toFixed(2)}%)
            </span>
          </p>
        </div>
      </div>

      {/* Exit Description */}
      <p className="text-[11px] text-muted-foreground mb-2 leading-relaxed">
        {exitSignal.exitDescription.split(' | ')[0]}
      </p>

      {/* Price Levels */}
      <div className="grid grid-cols-4 gap-1.5 text-[10px] mb-2 p-1.5 rounded bg-muted/30">
        <div>
          <span className="text-muted-foreground">Entry</span>
          <p className="font-mono font-medium">₹{exitSignal.entryPrice.toFixed(2)}</p>
        </div>
        <div>
          <span className="text-muted-foreground">Current</span>
          <p className={`font-mono font-medium ${isProfit ? 'text-emerald-600' : 'text-red-500'}`}>₹{exitSignal.currentPrice.toFixed(2)}</p>
        </div>
        <div>
          <span className="text-muted-foreground">SL</span>
          <p className="font-mono font-medium text-red-500">₹{exitSignal.stopLoss.toFixed(2)}</p>
        </div>
        <div>
          <span className="text-muted-foreground">Target</span>
          <p className="font-mono font-medium text-emerald-600">₹{exitSignal.target.toFixed(2)}</p>
        </div>
      </div>

      {/* Exit Button */}
      <Button
        size="sm"
        variant={exitSignal.urgency === 'IMMEDIATE' ? 'destructive' : 'outline'}
        className="w-full h-7 text-xs gap-1.5"
        onClick={() => closeTrade(exitSignal.tradeId)}
      >
        <LogOut className="h-3 w-3" />
        Close {exitSignal.tradeDirection} Position
      </Button>
    </div>
  );
}

function SignalCard({ signal }: { signal: Signal }) {
  const isBuy = signal.signalType === 'BUY';
  const isNeutral = signal.signalType === 'NEUTRAL';
  const time = new Date(signal.timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const strength = signal.strength || 'MODERATE';
  const sConfig = strengthConfig[strength];
  const risk = Math.abs(signal.entryPrice - signal.stopLoss);
  const reward = Math.abs(signal.target - signal.entryPrice);

  // Get regime info for blocked signals
  const regimeInfo = signal.regimeInfo;
  const blockedFilter = regimeInfo?.filters.find(f => !f.passed);

  return (
    <div className={`p-3 rounded-lg border transition-colors ${
      isNeutral
        ? 'border-amber-500/20 bg-amber-500/5 hover:border-amber-500/40'
        : isBuy
          ? 'border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/40'
          : 'border-red-500/20 bg-red-500/5 hover:border-red-500/40'
    }`}>
      {/* Header */}
      <div className="flex items-start gap-2 mb-2">
        <div className={`p-1.5 rounded-md shrink-0 ${
          isNeutral
            ? 'bg-amber-100 text-amber-700'
            : isBuy
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-red-100 text-red-700'
        }`}>
          {isNeutral ? <Eye className="h-4 w-4" /> : isBuy ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-sm">{signal.stock}</span>
            <Badge
              variant={isNeutral ? 'outline' : isBuy ? 'default' : 'destructive'}
              className={`text-[10px] px-1.5 py-0 h-4 ${
                isNeutral
                  ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                  : isBuy
                    ? 'bg-emerald-600'
                    : 'bg-red-600'
              }`}
            >
              {signal.signalType}
            </Badge>
            {/* Regime badge */}
            {regimeInfo && (
              <Badge
                variant="outline"
                className={`text-[9px] px-1 py-0 h-4 ${
                  regimeInfo.regime === 'TRENDING'
                    ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30'
                    : regimeInfo.regime === 'OVEREXTENDED'
                      ? 'bg-red-500/15 text-red-600 border-red-500/30'
                      : regimeInfo.regime === 'LOW_VOLATILITY'
                        ? 'bg-slate-500/15 text-slate-500 border-slate-500/30'
                        : regimeInfo.regime === 'LUNCH_SESSION'
                          ? 'bg-purple-500/15 text-purple-600 border-purple-500/30'
                          : regimeInfo.regime === 'OPENING_VOLATILITY'
                            ? 'bg-orange-500/15 text-orange-600 border-orange-500/30'
                            : 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                }`}
              >
                {regimeInfo.regime === 'TRENDING' ? '📈' : regimeInfo.regime === 'CHOPPY' ? '〰️' : regimeInfo.regime === 'LOW_VOLATILITY' ? '😴' : regimeInfo.regime === 'LUNCH_SESSION' ? '🍽️' : regimeInfo.regime === 'OPENING_VOLATILITY' ? '⚡' : regimeInfo.regime === 'OVEREXTENDED' ? '🚀' : '⛔'} {regimeInfo.regime.replace(/_/g, ' ')}
              </Badge>
            )}
            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 ${sConfig.bg} ${sConfig.color} ${sConfig.border}`}>
              <Zap className="h-2.5 w-2.5 mr-0.5" />
              {sConfig.label}
            </Badge>
            <Badge
              variant="outline"
              className={`text-[10px] px-1.5 py-0 h-4 ${
                signal.shouldOpenTrade
                  ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                  : 'bg-muted/50 text-muted-foreground border-border/50'
              }`}
            >
              {signal.shouldOpenTrade ? (
                <><Target className="h-2.5 w-2.5 mr-0.5" /> TRADE</>
              ) : (
                <><Eye className="h-2.5 w-2.5 mr-0.5" /> WATCH</>
              )}
            </Badge>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {time} · {signal.timeframe}{!isNeutral && risk > 0 ? ` · R:R 1:${(reward / risk).toFixed(1)}` : ''}
          </p>
          {/* Show blocking filter for NEUTRAL signals */}
          {isNeutral && blockedFilter && (
            <p className="text-[10px] text-red-500/80 mt-0.5">
              ⛔ {blockedFilter.filter} blocked: {blockedFilter.reason.slice(0, 80)}
            </p>
          )}
          {/* Show session info */}
          {regimeInfo && regimeInfo.session !== 'MORNING' && regimeInfo.session !== 'AFTERNOON' && (
            <p className="text-[10px] text-amber-600 mt-0.5">
              🕐 Session: {regimeInfo.session.replace('_', ' ')}
            </p>
          )}
        </div>
      </div>

      {/* Risk:Reward Bar */}
      <div className="mb-2">
        <RiskRewardBar entry={signal.entryPrice} sl={signal.stopLoss} target={signal.target} isBuy={isBuy} />
      </div>

      {/* Indicator Values */}
      {signal.indicators && (
        <div className="grid grid-cols-3 gap-1.5 text-[11px] mb-2 p-1.5 rounded bg-muted/30">
          <div>
            <span className="text-muted-foreground">RSI</span>
            <p className={`font-mono font-medium ${
              signal.indicators.rsi >= 55 && signal.indicators.rsi <= 70 ? 'text-emerald-600' :
              signal.indicators.rsi > 70 ? 'text-red-500' : 'text-foreground'
            }`}>{signal.indicators.rsi.toFixed(1)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">ADX</span>
            <p className={`font-mono font-medium ${signal.indicators.adx >= 20 ? 'text-emerald-600' : ''}`}>
              {signal.indicators.adx.toFixed(1)}
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Vol Spike</span>
            <p className={`font-mono font-medium ${signal.indicators.volumeSpike ? 'text-amber-600' : ''}`}>
              {signal.indicators.volumeSpike ? 'Yes' : 'No'}
            </p>
          </div>
        </div>
      )}

      {/* Conditions Passed/Failed */}
      {(signal.conditionsPassed || signal.conditionsFailed) && (
        <div className="mb-2 flex flex-wrap gap-1">
          {(signal.conditionsPassed || []).map((c) => (
            <Badge key={c} variant="outline" className="text-[9px] px-1 py-0 h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
              ✓ {c}
            </Badge>
          ))}
          {(signal.conditionsFailed || []).map((c) => (
            <Badge key={c} variant="outline" className="text-[9px] px-1 py-0 h-4 bg-red-500/10 text-red-500 border-red-500/20">
              ✗ {c}
            </Badge>
          ))}
        </div>
      )}

      {/* Execute Button */}
      <Button
        size="sm"
        variant="outline"
        className="w-full h-7 text-xs gap-1.5"
        onClick={() => console.log(`[EXECUTE INTENT] ${signal.signalType} ${signal.stock} @ ₹${signal.entryPrice}`)}
      >
        <Crosshair className="h-3 w-3" />
        Execute Signal
      </Button>
    </div>
  );
}

export function LiveSignals() {
  const { recentSignals, recentExitSignals } = useTradingStore();

  // Combine entry and exit signals, sorted by time (most recent first)
  const allSignals: Array<{ type: 'entry'; signal: Signal } | { type: 'exit'; signal: ExitSignal }> = [
    ...recentSignals.map(s => ({ type: 'entry' as const, signal: s })),
    ...recentExitSignals.map(s => ({ type: 'exit' as const, signal: s })),
  ].sort((a, b) => b.signal.timestamp - a.signal.timestamp);

  // Count exit alerts by urgency
  const immediateExits = recentExitSignals.filter(e => e.urgency === 'IMMEDIATE').length;
  const warningExits = recentExitSignals.filter(e => e.urgency === 'WARNING').length;

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            Live Signals
          </div>
          <div className="flex items-center gap-1.5">
            {immediateExits > 0 && (
              <Badge variant="destructive" className="text-[10px] px-1.5 gap-0.5 animate-pulse">
                🚨 {immediateExits} Exit
              </Badge>
            )}
            {warningExits > 0 && (
              <Badge variant="outline" className="text-[10px] px-1.5 gap-0.5 bg-amber-500/10 text-amber-600 border-amber-500/20">
                ⚠️ {warningExits} Warn
              </Badge>
            )}
            <Badge variant="outline" className="text-xs">
              {recentSignals.length} entry
            </Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <ScrollArea className="h-[350px]">
          {allSignals.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[250px] text-muted-foreground">
              <TrendingDown className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm font-medium">No signals yet</p>
              <p className="text-xs mt-1">Start the bot to begin scanning</p>
              <p className="text-[11px] mt-2 text-muted-foreground/70 max-w-[200px] text-center">
                Entry &amp; EXIT signals will appear here when conditions are met
              </p>
            </div>
          ) : (
            <div className="space-y-2 px-1">
              {allSignals.map((item) => (
                item.type === 'exit'
                  ? <ExitSignalCard key={item.signal.id} exitSignal={item.signal} />
                  : <SignalCard key={item.signal.id} signal={item.signal} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
