'use client';

import { useTradingBot } from '@/hooks/use-trading-bot';
import { useTradingStore } from '@/lib/trading-store';
import { BotControls } from '@/components/trading/bot-controls';
import { DailySummary } from '@/components/trading/daily-summary';
import { LiveSignals } from '@/components/trading/live-signals';
import { ActiveTrades } from '@/components/trading/active-trades';
import { MarketScanner } from '@/components/trading/market-scanner';
import { ConfigPanel } from '@/components/trading/config-panel';
import { ActivityLog } from '@/components/trading/activity-log';
import { TradeHistory } from '@/components/trading/trade-history';
import { PerformanceMetrics } from '@/components/trading/performance-metrics';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Bot, Wifi, Radio } from 'lucide-react';

export default function TradingDashboard() {
  const { isConnected, isRunning, quotes, liveDataEnabled } = useTradingStore();
  useTradingBot();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-1.5 rounded-lg bg-primary text-primary-foreground">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight">IntradayBot</h1>
                <p className="text-xs text-muted-foreground">NSE Live Market Trading System</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {isRunning && quotes.length > 0 && (
                <div className="hidden md:flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground">Live:</span>
                  {quotes.slice(0, 5).map((q) => (
                    <Badge key={q.symbol} variant="outline" className="text-xs px-1.5 py-0 font-mono">
                      {q.symbol} ₹{q.price.toFixed(1)}
                      <span className={q.change >= 0 ? 'text-emerald-600 ml-1' : 'text-red-500 ml-1'}>
                        {q.change >= 0 ? '▲' : '▼'}
                      </span>
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-1.5">
                {liveDataEnabled && isRunning ? (
                  <Badge variant="outline" className="text-xs gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                    <Radio className="h-3 w-3 animate-pulse" /> Live
                  </Badge>
                ) : isConnected ? (
                  <Wifi className="h-4 w-4 text-emerald-500" />
                ) : (
                  <Wifi className="h-4 w-4 text-red-400" />
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] mx-auto w-full px-4 py-4 space-y-4">
        {/* Bot Controls */}
        <BotControls />

        {/* Daily Summary */}
        <DailySummary />

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Left: Signals + Active Trades */}
          <div className="lg:col-span-1 space-y-4">
            <LiveSignals />
            <ActiveTrades />
          </div>

          {/* Center: Market Scanner + Performance */}
          <div className="lg:col-span-1 space-y-4">
            <MarketScanner />
            <PerformanceMetrics />
          </div>

          {/* Right: Config + Log + History */}
          <div className="lg:col-span-1 space-y-4">
            <ConfigPanel />
            <Tabs defaultValue="log" className="w-full">
              <TabsList className="w-full h-8">
                <TabsTrigger value="log" className="text-xs flex-1">Activity Log</TabsTrigger>
                <TabsTrigger value="history" className="text-xs flex-1">Trade History</TabsTrigger>
              </TabsList>
              <TabsContent value="log" className="mt-2">
                <ActivityLog />
              </TabsContent>
              <TabsContent value="history" className="mt-2">
                <TradeHistory />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 bg-card/50 mt-auto">
        <div className="max-w-[1600px] mx-auto px-4 py-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Bot className="h-3.5 w-3.5" />
              <span>IntradayBot v2.0 — NSE Live Market Data (Yahoo Finance)</span>
            </div>
            <div className="flex items-center gap-4">
              <span>Risk First, Profit Second</span>
              <span>₹1K–₹50K Capital Range</span>
              <span>5m / 15m Live Candles</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
