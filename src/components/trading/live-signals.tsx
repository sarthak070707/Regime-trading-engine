'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight, Zap, Crosshair, Target, Eye } from 'lucide-react';
import type { Signal, SignalStrength } from '@/lib/trading-store';

const strengthConfig: Record<SignalStrength, { label: string; color: string; bg: string; border: string }> = {
  STRONG: { label: 'STRONG', color: 'text-emerald-700', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30' },
  MODERATE: { label: 'MODERATE', color: 'text-amber-700', bg: 'bg-amber-500/15', border: 'border-amber-500/30' },
  WEAK: { label: 'WEAK', color: 'text-muted-foreground', bg: 'bg-muted/50', border: 'border-border/50' },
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

function SignalCard({ signal }: { signal: Signal }) {
  const isBuy = signal.signalType === 'BUY';
  const time = new Date(signal.timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const strength = signal.strength || 'MODERATE';
  const sConfig = strengthConfig[strength];
  const risk = Math.abs(signal.entryPrice - signal.stopLoss);
  const reward = Math.abs(signal.target - signal.entryPrice);

  const handleExecute = () => {
    console.log(`[EXECUTE INTENT] ${signal.signalType} ${signal.stock} @ ₹${signal.entryPrice} | SL: ₹${signal.stopLoss} | TGT: ₹${signal.target}`);
  };

  return (
    <div className={`p-3 rounded-lg border transition-colors ${
      isBuy ? 'border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/40' : 'border-red-500/20 bg-red-500/5 hover:border-red-500/40'
    }`}>
      {/* Header */}
      <div className="flex items-start gap-2 mb-2">
        <div className={`p-1.5 rounded-md shrink-0 ${isBuy ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
          {isBuy ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-sm">{signal.stock}</span>
            <Badge variant={isBuy ? 'default' : 'destructive'} className="text-[10px] px-1.5 py-0 h-4">
              {signal.signalType}
            </Badge>
            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 ${sConfig.bg} ${sConfig.color} ${sConfig.border}`}>
              <Zap className="h-2.5 w-2.5 mr-0.5" />
              {sConfig.label}
            </Badge>
            {/* TRADE or WATCH badge */}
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
            {time} · {signal.timeframe} · R:R 1:{(risk > 0 ? reward / risk : 0).toFixed(1)}
          </p>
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
        onClick={handleExecute}
      >
        <Crosshair className="h-3 w-3" />
        Execute Signal
      </Button>
    </div>
  );
}

export function LiveSignals() {
  const { recentSignals } = useTradingStore();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            Live Signals
          </div>
          <Badge variant="outline" className="text-xs">
            {recentSignals.length} signals
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <ScrollArea className="h-[300px]">
          {recentSignals.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[220px] text-muted-foreground">
              <TrendingDown className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm font-medium">No signals yet</p>
              <p className="text-xs mt-1">Start the bot to begin scanning</p>
            </div>
          ) : (
            <div className="space-y-2 px-1">
              {recentSignals.map((signal) => (
                <SignalCard key={signal.id} signal={signal} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
