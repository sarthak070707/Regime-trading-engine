'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { History, ArrowUpRight, ArrowDownRight, Target, ShieldAlert, AlertTriangle, TrendingUp } from 'lucide-react';
import type { Trade } from '@/lib/trading-store';

const exitReasonLabels: Record<string, { label: string; color: string; bg: string }> = {
  STOP_LOSS_HIT: { label: 'Stop Loss', color: 'text-red-600', bg: 'bg-red-500/10 border-red-500/20' },
  TARGET_HIT: { label: 'Target Hit', color: 'text-emerald-600', bg: 'bg-emerald-500/10 border-emerald-500/20' },
  TRAILING_STOP: { label: 'Trail Stop', color: 'text-amber-600', bg: 'bg-amber-500/10 border-amber-500/20' },
  SIGNAL_REVERSAL: { label: 'Reversal', color: 'text-amber-600', bg: 'bg-amber-500/10 border-amber-500/20' },
  RSI_OVERBOUGHT: { label: 'RSI OB', color: 'text-red-600', bg: 'bg-red-500/10 border-red-500/20' },
  RSI_OVERSOLD: { label: 'RSI OS', color: 'text-red-600', bg: 'bg-red-500/10 border-red-500/20' },
  EMA_CROSSOVER: { label: 'EMA Cross', color: 'text-amber-600', bg: 'bg-amber-500/10 border-amber-500/20' },
  OPPOSITE_SIGNAL: { label: 'Opp Signal', color: 'text-amber-600', bg: 'bg-amber-500/10 border-amber-500/20' },
  MARKET_CLOSE: { label: 'Mkt Close', color: 'text-sky-600', bg: 'bg-sky-500/10 border-sky-500/20' },
  MANUAL_CLOSE: { label: 'Manual', color: 'text-muted-foreground', bg: 'bg-muted/50 border-border/50' },
  BOT_STOPPED: { label: 'Bot Stop', color: 'text-sky-600', bg: 'bg-sky-500/10 border-sky-500/20' },
  ENGINE_RESET: { label: 'Reset', color: 'text-sky-600', bg: 'bg-sky-500/10 border-sky-500/20' },
  TAKE_PROFIT_HALF: { label: '1:1 Book', color: 'text-emerald-600', bg: 'bg-emerald-500/10 border-emerald-500/20' },
  ADX_WEAKENING: { label: 'ADX Weak', color: 'text-amber-600', bg: 'bg-amber-500/10 border-amber-500/20' },
  VOLUME_DRYING: { label: 'Vol Dry', color: 'text-amber-600', bg: 'bg-amber-500/10 border-amber-500/20' },
  REMOVED_FROM_WATCHLIST: { label: 'Removed', color: 'text-sky-600', bg: 'bg-sky-500/10 border-sky-500/20' },
};

function ClosedTradeRow({ trade }: { trade: Trade }) {
  const isBuy = trade.signalType === 'BUY';
  const isProfit = (trade.pnl || 0) > 0;
  const entryTime = new Date(trade.entryTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const exitTime = trade.exitTime ? new Date(trade.exitTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-';

  // Duration
  const duration = trade.exitTime
    ? Math.round((trade.exitTime - trade.entryTime) / 60000)
    : 0;
  const durationStr = duration >= 60 ? `${Math.floor(duration / 60)}h ${duration % 60}m` : `${duration}m`;

  const exitReason = trade.exitReason || 'UNKNOWN';
  const exitConfig = exitReasonLabels[exitReason] || { label: exitReason, color: 'text-muted-foreground', bg: 'bg-muted/50 border-border/50' };

  return (
    <div className={`flex items-center gap-3 py-2 px-2 border-b border-border/30 last:border-0 hover:bg-accent/30 text-xs ${
      isProfit ? 'border-l-2 border-l-emerald-500' : 'border-l-2 border-l-red-500'
    }`}>
      <div className={`p-1 rounded ${isBuy ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
        {isBuy ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium">{trade.stock}</span>
          <span className="text-muted-foreground">{trade.signalType}</span>
          <Badge variant="outline" className={`text-[9px] px-1 py-0 h-4 ${exitConfig.bg} ${exitConfig.color}`}>
            {exitConfig.label}
          </Badge>
        </div>
        <div className="text-muted-foreground mt-0.5">
          {entryTime} → {exitTime} ({durationStr}) · Qty: {trade.quantity}
        </div>
      </div>
      <div className="text-right">
        <p className={`font-medium ${isProfit ? 'text-emerald-600' : 'text-red-500'}`}>
          {isProfit ? '+' : ''}₹{trade.pnl?.toFixed(2)}
        </p>
        <p className={`text-[10px] ${isProfit ? 'text-emerald-600' : 'text-red-500'}`}>
          {isProfit ? '+' : ''}{trade.pnlPercent?.toFixed(2)}%
        </p>
      </div>
    </div>
  );
}

export function TradeHistory() {
  const { closedTrades } = useTradingStore();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <History className="h-4 w-4" />
          Trade History
          <Badge variant="outline" className="text-xs ml-auto">
            {closedTrades.length} trades
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-1">
        <ScrollArea className="h-[250px]">
          {closedTrades.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
              <History className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No trade history</p>
              <p className="text-xs">Completed trades will appear here</p>
            </div>
          ) : (
            <div>
              {closedTrades.map((trade) => (
                <ClosedTradeRow key={trade.id} trade={trade} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
