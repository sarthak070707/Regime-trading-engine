'use client';

import { useTradingStore } from '@/lib/trading-store';
import { useTradingBot } from '@/hooks/use-trading-bot';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Play, Square, Wifi, WifiOff, Activity, Radio } from 'lucide-react';

export function BotControls() {
  const { isRunning, isConnected, config } = useTradingStore();
  const { startBot, stopBot } = useTradingBot();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Bot Control
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
              <Radio className="h-3 w-3 animate-pulse" />
              Live Market
            </Badge>
            <Badge variant={isConnected ? 'default' : 'destructive'} className="text-xs">
              {isConnected ? (
                <><Wifi className="h-3 w-3 mr-1" /> Connected</>
              ) : (
                <><WifiOff className="h-3 w-3 mr-1" /> Offline</>
              )}
            </Badge>
            <Badge variant={isRunning ? 'default' : 'secondary'} className="text-xs">
              {isRunning ? 'Running' : 'Stopped'}
            </Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              Capital: ₹{config.capital.toLocaleString()} | Risk: {config.riskPerTrade}% per trade
            </p>
            <p className="text-xs text-muted-foreground">
              Watchlist: {config.watchlist.length} stocks | Timeframe: {config.timeframe} | Data: Yahoo Finance (NSE)
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Auto</span>
              <Switch
                checked={isRunning}
                onCheckedChange={(checked) => {
                  if (checked) startBot();
                  else stopBot();
                }}
              />
            </div>
            {!isRunning ? (
              <Button
                size="sm"
                onClick={startBot}
                className="gap-1"
              >
                <Play className="h-3 w-3" /> Start Bot
              </Button>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                onClick={stopBot}
                className="gap-1"
              >
                <Square className="h-3 w-3" /> Stop Bot
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
