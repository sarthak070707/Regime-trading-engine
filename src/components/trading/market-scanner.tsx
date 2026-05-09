'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { BarChart3, Radio, TrendingUp, TrendingDown } from 'lucide-react';
import type { StockQuoteWithIndicators } from '@/lib/trading-store';

const NSE_NAMES: Record<string, string> = {
  RELIANCE: 'Reliance Industries', SBIN: 'State Bank of India', TATASTEEL: 'Tata Steel',
  HDFCBANK: 'HDFC Bank', INFY: 'Infosys', WIPRO: 'Wipro', ICICIBANK: 'ICICI Bank',
  TCS: 'Tata Consultancy', AXISBANK: 'Axis Bank', KOTAKBANK: 'Kotak Mahindra',
  ADANIENT: 'Adani Enterprises', BAJFINANCE: 'Bajaj Finance', MARUTI: 'Maruti Suzuki',
  SUNPHARMA: 'Sun Pharma', HCLTECH: 'HCL Technologies', RPOWER: 'Reliance Power',
  YESBANK: 'Yes Bank', SUZLON: 'Suzlon Energy', IFCI: 'IFCI Ltd', NMDC: 'NMDC Ltd',
  BANKBARODA: 'Bank of Baroda', PNB: 'PNB', IDFCFIRSTB: 'IDFC First Bank',
};

function IndicatorBar({ label, value, min, max, goodRange }: { label: string; value: number; min: number; max: number; goodRange?: [number, number] }) {
  const percent = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const isGood = goodRange ? (value >= goodRange[0] && value <= goodRange[1]) : false;

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={`font-mono ${isGood ? 'text-emerald-600 font-medium' : 'font-medium'}`}>{value.toFixed(2)}</span>
      </div>
      <div className="h-1 bg-muted rounded-full overflow-hidden">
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
  const name = NSE_NAMES[stock.symbol] || stock.symbol;
  const isPositive = quote && quote.change >= 0;

  return (
    <div className="p-3 rounded-lg border border-border/50 bg-card hover:border-border transition-colors">
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="font-semibold text-sm">{stock.symbol}</span>
          <p className="text-xs text-muted-foreground truncate max-w-[120px]">{name}</p>
        </div>
        {quote && (
          <div className="text-right">
            <p className="font-mono font-medium text-sm">₹{quote.price.toFixed(2)}</p>
            <div className={`flex items-center gap-0.5 text-xs ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}>
              {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              <span>{isPositive ? '+' : ''}{quote.changePercent.toFixed(2)}%</span>
            </div>
          </div>
        )}
      </div>
      {stock.indicators ? (
        <div className="space-y-2">
          <IndicatorBar label="RSI" value={stock.indicators.rsi} min={0} max={100} goodRange={[55, 70]} />
          <IndicatorBar label="ADX" value={stock.indicators.adx} min={0} max={60} goodRange={[20, 50]} />
          <div className="grid grid-cols-2 gap-1.5 text-xs mt-1.5 pt-1.5 border-t border-border/50">
            <div>
              <span className="text-muted-foreground">EMA9: </span>
              <span className="font-mono font-medium">₹{stock.indicators.ema9.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-muted-foreground">EMA20: </span>
              <span className="font-mono font-medium">₹{stock.indicators.ema20.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-muted-foreground">+DI: </span>
              <span className="font-mono font-medium">{stock.indicators.plusDI.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-muted-foreground">-DI: </span>
              <span className="font-mono font-medium">{stock.indicators.minusDI.toFixed(1)}</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            {stock.indicators.volumeSpike && (
              <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-600 border-amber-500/20 h-5">
                📊 Volume Spike
              </Badge>
            )}
            {quote && (
              <span className="text-xs text-muted-foreground ml-auto">
                Vol: {(quote.volume / 1000000).toFixed(1)}M
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
          <Radio className="h-3 w-3 animate-pulse" />
          Loading live data...
        </div>
      )}
    </div>
  );
}

export function MarketScanner() {
  const { stockQuotes, isRunning, quotes } = useTradingStore();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <BarChart3 className="h-4 w-4" />
          Market Scanner
          {isRunning && quotes.length > 0 && (
            <Badge variant="outline" className="text-xs gap-1 ml-auto bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
              <Radio className="h-3 w-3 animate-pulse" /> Live
            </Badge>
          )}
          {!isRunning && <span className="text-xs text-muted-foreground font-normal ml-auto">(Start bot to scan)</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <ScrollArea className="h-[350px]">
          {stockQuotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[250px] text-muted-foreground">
              <BarChart3 className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No market data</p>
              <p className="text-xs">Start the bot to fetch live NSE data</p>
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
