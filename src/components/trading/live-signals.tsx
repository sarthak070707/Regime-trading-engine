'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import type { Signal } from '@/lib/trading-store';

function SignalCard({ signal }: { signal: Signal }) {
  const isBuy = signal.signalType === 'BUY';
  const time = new Date(signal.timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border border-border/50 bg-card hover:bg-accent/50 transition-colors">
      <div className={`p-2 rounded-md ${isBuy ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
        {isBuy ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm">{signal.stock}</span>
          <Badge variant={isBuy ? 'default' : 'destructive'} className="text-xs px-1.5 py-0">
            {signal.signalType}
          </Badge>
        </div>
        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
          <span>Entry: ₹{signal.entryPrice}</span>
          <span>SL: ₹{signal.stopLoss}</span>
          <span>TGT: ₹{signal.target}</span>
        </div>
      </div>
      <div className="text-right">
        <p className="text-xs text-muted-foreground">{time}</p>
        {signal.indicators && (
          <div className="flex items-center gap-1 mt-1">
            <span className="text-xs text-muted-foreground">RSI: {signal.indicators.rsi}</span>
          </div>
        )}
      </div>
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
        <ScrollArea className="h-[280px]">
          {recentSignals.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
              <TrendingDown className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No signals yet</p>
              <p className="text-xs">Start the bot to begin scanning</p>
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
