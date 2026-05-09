'use client';

import { useTradingStore } from '@/lib/trading-store';
import { useTradingBot } from '@/hooks/use-trading-bot';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Activity, X, ArrowUpRight, ArrowDownRight, Clock, Target, ShieldAlert } from 'lucide-react';
import type { Trade } from '@/lib/trading-store';

function getTimeInTrade(entryTime: number): string {
  const diff = Date.now() - entryTime;
  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) return `${hrs}h ${remMins}m`;
  return `${mins}m`;
}

function RRProgressBar({ entry, sl, target, current, isBuy }: { entry: number; sl: number; target: number; current: number; isBuy: boolean }) {
  const risk = Math.abs(entry - sl);
  const reward = Math.abs(target - entry);
  if (risk === 0) return null;

  // Progress: how far from entry to target has price moved
  let progress = 0;
  if (isBuy) {
    progress = current >= target ? 100 : current <= sl ? 0 : ((current - entry) / (target - entry)) * 100;
  } else {
    progress = current <= target ? 100 : current >= sl ? 0 : ((entry - current) / (entry - target)) * 100;
  }
  progress = Math.max(0, Math.min(100, progress));

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-red-500">SL ₹{sl.toFixed(2)}</span>
        <span className="font-medium">{progress.toFixed(0)}% to target</span>
        <span className="text-emerald-600">TGT ₹{target.toFixed(2)}</span>
      </div>
      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${progress >= 100 ? 'bg-emerald-500' : progress >= 50 ? 'bg-amber-500' : 'bg-sky-500'}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

function ActiveTradeCard({ trade }: { trade: Trade }) {
  const { closeTrade } = useTradingBot();
  const { quotes } = useTradingStore();
  const isBuy = trade.signalType === 'BUY';

  const currentQuote = quotes.find(q => q.symbol === trade.stock);
  const currentPrice = currentQuote?.price || trade.entryPrice;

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

  return (
    <div className={`p-3 rounded-lg border transition-colors ${
      isProfit ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-red-500/20 bg-red-500/5'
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
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Entry / SL / Target */}
      <div className="grid grid-cols-3 gap-2 text-xs mb-2">
        <div>
          <p className="text-muted-foreground">Entry</p>
          <p className="font-mono font-medium">₹{trade.entryPrice.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Stop Loss</p>
          <p className="font-mono font-medium text-red-500">₹{trade.stopLoss.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Target</p>
          <p className="font-mono font-medium text-emerald-600">₹{trade.target.toFixed(2)}</p>
        </div>
      </div>

      {/* R:R Progress Bar */}
      <div className="mb-2">
        <RRProgressBar
          entry={trade.entryPrice}
          sl={trade.stopLoss}
          target={trade.target}
          current={currentPrice}
          isBuy={isBuy}
        />
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-1.5 border-t border-border/30 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Target className="h-2.5 w-2.5" />
          R:R = 1:{riskReward.toFixed(1)}
        </span>
        {trade.trailingStop && (
          <span className="flex items-center gap-1 text-amber-600">
            <ShieldAlert className="h-2.5 w-2.5" />
            Trail SL: ₹{trade.trailingStop.toFixed(2)}
          </span>
        )}
        {currentQuote && (
          <span className="font-mono">
            LTP: ₹{currentPrice.toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}

export function ActiveTrades() {
  const { activeTrades } = useTradingStore();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Active Trades
          </div>
          <Badge variant={activeTrades.length > 0 ? 'default' : 'secondary'} className="text-xs">
            {activeTrades.length} open
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <ScrollArea className="h-[300px]">
          {activeTrades.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[220px] text-muted-foreground">
              <Activity className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm font-medium">No active trades</p>
              <p className="text-xs mt-1">Trades will appear here when executed</p>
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
