'use client';

import { useState, useEffect } from 'react';
import { useTradingStore } from '@/lib/trading-store';
import { useTradingBot } from '@/hooks/use-trading-bot';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Play, Square, Wifi, WifiOff, Radio, Activity, Clock, Database, Zap, Loader2 } from 'lucide-react';
import type { MarketStatus } from '@/lib/trading-store';

const marketStatusConfig: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  PRE_MARKET: { label: 'Pre-Market', color: 'text-amber-700', bg: 'bg-amber-500/10 border-amber-500/20', dot: 'bg-amber-500' },
  OPEN: { label: 'Market Open', color: 'text-emerald-700', bg: 'bg-emerald-500/10 border-emerald-500/20', dot: 'bg-emerald-500' },
  CLOSED: { label: 'Market Closed', color: 'text-red-700', bg: 'bg-red-500/10 border-red-500/20', dot: 'bg-red-500' },
};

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

function ScanCountdown({ lastScanTime, cycleSeconds }: { lastScanTime: number; cycleSeconds: number }) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      if (lastScanTime > 0) {
        const elapsed = (Date.now() - lastScanTime) / 1000;
        const left = Math.max(0, cycleSeconds - elapsed);
        setRemaining(Math.ceil(left));
      }
    }, 500);
    return () => clearInterval(timer);
  }, [lastScanTime, cycleSeconds]);

  if (lastScanTime === 0) return null;

  const progress = lastScanTime > 0
    ? Math.min(100, ((Date.now() - lastScanTime) / 1000 / cycleSeconds) * 100)
    : 0;

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 max-w-[120px]">
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
      <span className="text-[11px] text-muted-foreground font-mono tabular-nums w-12">
        {remaining}s
      </span>
    </div>
  );
}

export function BotControls() {
  const { isRunning, isConnected, config, liveDataEnabled, marketStatus: storeMarketStatus, lastScanTime, scanCycleSeconds, activeTrades, recentSignals, stockQuotes } = useTradingStore();
  const { startBot, stopBot } = useTradingBot();
  const [marketStatus, setMarketStatus] = useState<MarketStatus | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    setMarketStatus(getMarketStatus());
    const timer = setInterval(() => setMarketStatus(getMarketStatus()), 30000);
    return () => clearInterval(timer);
  }, []);

  const effectiveMarketStatus = storeMarketStatus || marketStatus || 'CLOSED';
  const mStatus = marketStatusConfig[effectiveMarketStatus] || marketStatusConfig.CLOSED;
  const cycleSeconds = scanCycleSeconds || 15;

  const handleStart = async () => {
    setStarting(true);
    try {
      await startBot();
    } finally {
      // Small delay to let the bot initialize
      setTimeout(() => setStarting(false), 1000);
    }
  };

  const handleStop = async () => {
    await stopBot();
  };

  return (
    <Card className="border-border/50 overflow-hidden">
      <CardContent className="p-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          {/* Left: Large Start/Stop Button */}
          <div className="shrink-0">
            {!isRunning ? (
              <Button
                onClick={handleStart}
                disabled={starting}
                size="lg"
                className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg shadow-emerald-600/25 h-14 px-8 text-base rounded-xl transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-70"
              >
                {starting ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Play className="h-6 w-6 fill-current" />
                )}
                {starting ? 'Starting...' : 'Start Bot'}
              </Button>
            ) : (
              <Button
                onClick={handleStop}
                size="lg"
                variant="destructive"
                className="gap-2 font-bold shadow-lg shadow-red-600/25 h-14 px-8 text-base rounded-xl transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <Square className="h-5 w-5 fill-current" />
                Stop Bot
                <span className="relative flex h-2.5 w-2.5 ml-1">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                </span>
              </Button>
            )}
          </div>

          {/* Center: Status Info */}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Connection Status */}
              <Badge variant={isConnected ? 'default' : 'destructive'} className="text-xs gap-1">
                {isConnected ? (
                  <><Wifi className="h-3 w-3" /> Connected</>
                ) : (
                  <><WifiOff className="h-3 w-3" /> Offline</>
                )}
              </Badge>

              {/* Running Status */}
              {isRunning && (
                <Badge variant="outline" className="text-xs gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  Running
                </Badge>
              )}

              {/* Market Status */}
              <Badge variant="outline" className={`text-xs gap-1.5 ${mStatus.bg} ${mStatus.color}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${mStatus.dot}`} />
                {mStatus.label}
              </Badge>

              {/* Data Source */}
              <Badge variant="outline" className="text-xs gap-1 bg-sky-500/10 text-sky-700 border-sky-500/20">
                <Database className="h-3 w-3" />
                Yahoo Finance (NSE)
              </Badge>

              {/* Live Data Badge */}
              {liveDataEnabled && isRunning && (
                <Badge variant="outline" className="text-xs gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                  <Radio className="h-3 w-3 animate-pulse" /> Live Data
                </Badge>
              )}
            </div>

            {/* Config Summary */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>Capital: <span className="font-medium text-foreground">₹{config.capital.toLocaleString()}</span></span>
              <span>Risk: <span className="font-medium text-foreground">{config.riskPerTrade}%</span>/trade</span>
              <span>Watchlist: <span className="font-medium text-foreground">{config.watchlist.length}</span> stocks</span>
              <span>TF: <span className="font-medium text-foreground">{config.timeframe}</span></span>
              {isRunning && activeTrades.length > 0 && (
                <span>Open: <span className="font-medium text-foreground">{activeTrades.length}</span></span>
              )}
              {isRunning && recentSignals.length > 0 && (
                <span>Signals: <span className="font-medium text-emerald-600">{recentSignals.length}</span></span>
              )}
              {isRunning && stockQuotes.length > 0 && (
                <span>Scanning: <span className="font-medium text-sky-600">{stockQuotes.length}</span> stocks</span>
              )}
            </div>

            {/* Scan Cycle Progress */}
            {isRunning && (
              <div className="flex items-center gap-2">
                <Zap className="h-3 w-3 text-muted-foreground" />
                <span className="text-[11px] text-muted-foreground">Next scan:</span>
                <ScanCountdown lastScanTime={lastScanTime || 0} cycleSeconds={cycleSeconds} />
              </div>
            )}
          </div>

          {/* Right: Auto Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-muted-foreground">Auto</span>
            <Switch
              checked={isRunning}
              onCheckedChange={(checked) => {
                if (checked) handleStart();
                else handleStop();
              }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
