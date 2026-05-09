'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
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
import { TradeRejections } from '@/components/trading/trade-rejections';
const PerformanceMetrics = dynamic(
  () => import('@/components/trading/performance-metrics').then(m => ({ default: m.PerformanceMetrics })),
  { ssr: false, loading: () => <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">Loading charts...</div> }
);
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Bot, Radio, Clock, Play, Square, Loader2, Database, Wifi, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MarketStatus } from '@/lib/trading-store';

function getMarketStatus(): MarketStatus {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + istOffset + (now.getTimezoneOffset() * 60000));
  const hours = ist.getHours();
  const minutes = ist.getMinutes();
  const timeNum = hours * 100 + minutes;

  if (timeNum >= 900 && timeNum < 915) return 'PRE_MARKET';
  if (timeNum >= 915 && timeNum < 1530) return 'OPEN';
  return 'CLOSED';
}

function getISTTime(): string {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + istOffset + (now.getTimezoneOffset() * 60000));
  return ist.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

const marketStatusConfig: Record<MarketStatus, { label: string; color: string; bg: string; dot: string }> = {
  PRE_MARKET: { label: 'PRE-MARKET', color: 'text-amber-700', bg: 'bg-amber-500/10 border-amber-500/20', dot: 'bg-amber-500' },
  OPEN: { label: 'MARKET OPEN', color: 'text-emerald-700', bg: 'bg-emerald-500/10 border-emerald-500/20', dot: 'bg-emerald-500' },
  CLOSED: { label: 'MARKET CLOSED', color: 'text-red-700', bg: 'bg-red-500/10 border-red-500/20', dot: 'bg-red-500' },
};

export default function TradingDashboard() {
  const { isConnected, isRunning, quotes, liveDataEnabled, marketStatus: storeMarketStatus, stockQuotes } = useTradingStore();
  const { startBot, stopBot } = useTradingBot();
  const [istTime, setIstTime] = useState<string | null>(null);
  const [marketStatus, setMarketStatus] = useState<MarketStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIstTime(getISTTime());
    setMarketStatus(getMarketStatus());
    const timer = setInterval(() => {
      setIstTime(getISTTime());
      setMarketStatus(getMarketStatus());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const effectiveMarketStatus = storeMarketStatus || marketStatus || 'CLOSED';
  const mStatus = marketStatusConfig[effectiveMarketStatus];

  const handleStart = async () => {
    setStarting(true);
    try {
      await startBot();
    } finally {
      setTimeout(() => setStarting(false), 1500);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-4 py-2">
          <div className="flex items-center justify-between gap-3">
            {/* Left: Logo & Title */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="p-2 rounded-xl bg-primary text-primary-foreground">
                <Bot className="h-5 w-5" />
              </div>
              <div className="hidden sm:block">
                <h1 className="text-base font-bold tracking-tight leading-tight">IntradayBot</h1>
                <p className="text-[11px] text-muted-foreground leading-tight">NSE Live Market Trading</p>
              </div>
            </div>

            {/* Center: Market Status + IST Clock */}
            <div className="flex items-center gap-3">
              <Badge variant="outline" className={`text-xs gap-1.5 ${mStatus.bg} ${mStatus.color}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${mStatus.dot} ${effectiveMarketStatus === 'OPEN' ? 'animate-pulse' : ''}`} />
                {mStatus.label}
              </Badge>
              <div className="flex items-center gap-1.5 text-sm font-mono font-medium tabular-nums">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <span>{mounted && istTime ? istTime : '--:--:--'}</span>
                <span className="text-[10px] text-muted-foreground">IST</span>
              </div>
            </div>

            {/* Right: Live quotes + Data source + Start/Stop */}
            <div className="flex items-center gap-3">
              {/* Connection Indicator */}
              <Badge variant={isConnected ? 'outline' : 'destructive'} className={`text-xs gap-1 ${isConnected ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : ''}`}>
                {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {isConnected ? 'Live' : 'Offline'}
              </Badge>

              {/* Data Source Badge */}
              <Badge variant="outline" className="text-xs gap-1 bg-sky-500/10 text-sky-700 border-sky-500/20 hidden sm:flex">
                <Database className="h-3 w-3" />
                Yahoo Finance
              </Badge>

              {/* Live quotes ticker */}
              {isRunning && quotes.length > 0 && (
                <div className="hidden lg:flex items-center gap-1.5 text-xs">
                  {quotes.slice(0, 4).map((q) => (
                    <Badge key={q.symbol} variant="outline" className="text-xs px-1.5 py-0 font-mono">
                      {q.symbol} ₹{q.price.toFixed(1)}
                      <span className={q.change >= 0 ? 'text-emerald-600 ml-1' : 'text-red-500 ml-1'}>
                        {q.change >= 0 ? '▲' : '▼'}
                      </span>
                    </Badge>
                  ))}
                </div>
              )}
              {liveDataEnabled && isRunning && (
                <Badge variant="outline" className="text-xs gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                  <Radio className="h-3 w-3 animate-pulse" /> Live
                </Badge>
              )}

              {/* LARGE Start/Stop Button */}
              {!isRunning ? (
                <Button
                  onClick={handleStart}
                  disabled={starting}
                  size="lg"
                  className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg shadow-emerald-600/20 h-11 px-6 text-sm disabled:opacity-70"
                >
                  {starting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Play className="h-5 w-5 fill-current" />
                  )}
                  <span className="hidden sm:inline">{starting ? 'Starting...' : 'Start Bot'}</span>
                </Button>
              ) : (
                <Button
                  onClick={stopBot}
                  size="lg"
                  variant="destructive"
                  className="gap-2 font-bold shadow-lg shadow-red-600/20 h-11 px-6 text-sm animate-pulse"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span className="hidden sm:inline">Stop Bot</span>
                </Button>
              )}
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
                <TabsTrigger value="rejections" className="text-xs flex-1">Rejections</TabsTrigger>
                <TabsTrigger value="history" className="text-xs flex-1">Trade History</TabsTrigger>
              </TabsList>
              <TabsContent value="log" className="mt-2">
                <ActivityLog />
              </TabsContent>
              <TabsContent value="rejections" className="mt-2">
                <TradeRejections />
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
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Bot className="h-3.5 w-3.5" />
              <span>IntradayBot v4.0 — Regime Engine + Live Market Data (Yahoo Finance)</span>
              {liveDataEnabled && isRunning && (
                <Badge variant="outline" className="text-[10px] gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                  <Radio className="h-2.5 w-2.5 animate-pulse" /> Live Data Active
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-4">
              <span>Regime: 6 States (TRENDING|CHOPPY|LOW_VOL|OPENING|LUNCH|OVEREXT)</span>
              <span>Filters: ADX + ATR + Body + VWAP + ORB + Session</span>
              <span>Auto Exit: SL / Target / Trail / RSI / EMA / Reversal</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
