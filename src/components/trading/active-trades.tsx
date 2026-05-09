'use client';

import { useTradingStore } from '@/lib/trading-store';
import { useTradingSocket } from '@/hooks/use-trading-socket';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Activity, X, ArrowUpRight, ArrowDownRight, Clock } from 'lucide-react';
import type { Trade } from '@/lib/trading-store';

function ActiveTradeCard({ trade }: { trade: Trade }) {
  const { closeTrade } = useTradingSocket();
  const isBuy = trade.signalType === 'BUY';
  const time = new Date(trade.entryTime).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const riskReward = Math.abs(trade.target - trade.entryPrice) / Math.abs(trade.entryPrice - trade.stopLoss);

  return (
    <div className="p-3 rounded-lg border border-border/50 bg-card">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-md ${isBuy ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
            {isBuy ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
          </div>
          <div>
            <span className="font-semibold text-sm">{trade.stock}</span>
            <Badge variant={isBuy ? 'default' : 'destructive'} className="text-xs ml-2 px-1.5 py-0">
              {trade.signalType}
            </Badge>
          </div>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0 text-destructive hover:text-destructive"
          onClick={() => closeTrade(trade.id)}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="text-muted-foreground">Entry</p>
          <p className="font-medium">₹{trade.entryPrice}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Stop Loss</p>
          <p className="font-medium text-red-500">₹{trade.stopLoss}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Target</p>
          <p className="font-medium text-emerald-600">₹{trade.target}</p>
        </div>
      </div>
      <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/50 text-xs text-muted-foreground">
        <span>Qty: {trade.quantity}</span>
        <span>R:R = 1:{riskReward.toFixed(1)}</span>
        <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{time}</span>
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
        <ScrollArea className="h-[280px]">
          {activeTrades.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
              <Activity className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No active trades</p>
              <p className="text-xs">Trades will appear here when executed</p>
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
