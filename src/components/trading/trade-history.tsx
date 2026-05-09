'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { History, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import type { Trade } from '@/lib/trading-store';

function ClosedTradeRow({ trade }: { trade: Trade }) {
  const isBuy = trade.signalType === 'BUY';
  const isProfit = (trade.pnl || 0) > 0;
  const entryTime = new Date(trade.entryTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const exitTime = trade.exitTime ? new Date(trade.exitTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-';

  return (
    <div className="flex items-center gap-3 py-2 px-2 border-b border-border/30 last:border-0 hover:bg-accent/30 text-xs">
      <div className={`p-1 rounded ${isBuy ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
        {isBuy ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium">{trade.stock}</span>
          <span className="text-muted-foreground">{trade.signalType}</span>
        </div>
        <div className="text-muted-foreground mt-0.5">
          {entryTime} → {exitTime} | {trade.exitReason || '-'}
        </div>
      </div>
      <div className="text-right">
        <p className={`font-medium ${isProfit ? 'text-emerald-600' : 'text-red-500'}`}>
          ₹{trade.pnl?.toFixed(2)}
        </p>
        <p className={`text-muted-foreground ${isProfit ? 'text-emerald-600' : 'text-red-500'}`}>
          {trade.pnlPercent?.toFixed(2)}%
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
