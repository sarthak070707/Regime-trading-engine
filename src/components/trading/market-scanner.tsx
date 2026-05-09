'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { BarChart3 } from 'lucide-react';
import type { StockQuoteWithIndicators } from '@/lib/trading-store';

function IndicatorBar({ label, value, min, max, goodRange }: { label: string; value: number; min: number; max: number; goodRange?: [number, number] }) {
  const percent = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const isGood = goodRange ? (value >= goodRange[0] && value <= goodRange[1]) : false;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={isGood ? 'text-emerald-600 font-medium' : 'font-medium'}>{value.toFixed(2)}</span>
      </div>
      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isGood ? 'bg-emerald-500' : 'bg-amber-500'
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function StockCard({ stock }: { stock: StockQuoteWithIndicators }) {
  const { quotes } = useTradingStore();
  const quote = quotes.find(q => q.symbol === stock.symbol);

  return (
    <div className="p-3 rounded-lg border border-border/50 bg-card">
      <div className="flex items-center justify-between mb-2">
        <span className="font-semibold text-sm">{stock.symbol}</span>
        {quote && (
          <div className="text-right">
            <p className="font-medium text-sm">₹{quote.price.toFixed(2)}</p>
            <p className={`text-xs ${quote.change >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
              {quote.change >= 0 ? '+' : ''}{quote.changePercent.toFixed(2)}%
            </p>
          </div>
        )}
      </div>
      {stock.indicators ? (
        <div className="space-y-2">
          <IndicatorBar label="RSI" value={stock.indicators.rsi} min={0} max={100} goodRange={[55, 70]} />
          <IndicatorBar label="ADX" value={stock.indicators.adx} min={0} max={60} goodRange={[20, 50]} />
          <div className="grid grid-cols-2 gap-2 text-xs mt-2 pt-2 border-t border-border/50">
            <div>
              <span className="text-muted-foreground">EMA9: </span>
              <span className="font-medium">₹{stock.indicators.ema9}</span>
            </div>
            <div>
              <span className="text-muted-foreground">EMA20: </span>
              <span className="font-medium">₹{stock.indicators.ema20}</span>
            </div>
            <div>
              <span className="text-muted-foreground">+DI: </span>
              <span className="font-medium">{stock.indicators.plusDI}</span>
            </div>
            <div>
              <span className="text-muted-foreground">-DI: </span>
              <span className="font-medium">{stock.indicators.minusDI}</span>
            </div>
          </div>
          {stock.indicators.volumeSpike && (
            <div className="text-xs text-amber-600 font-medium mt-1">📊 Volume Spike!</div>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Calculating indicators...</p>
      )}
    </div>
  );
}

export function MarketScanner() {
  const { stockQuotes, isRunning } = useTradingStore();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <BarChart3 className="h-4 w-4" />
          Market Scanner
          {!isRunning && <span className="text-xs text-muted-foreground font-normal">(Start bot to scan)</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <ScrollArea className="h-[350px]">
          {stockQuotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[250px] text-muted-foreground">
              <BarChart3 className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No market data</p>
              <p className="text-xs">Start the bot to begin scanning</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 px-1">
              {stockQuotes.map((stock) => (
                <StockCard key={stock.symbol} stock={stock} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
