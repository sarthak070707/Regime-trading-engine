'use client';

import { useTradingStore } from '@/lib/trading-store';
import { useTradingSocket } from '@/hooks/use-trading-socket';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Play, Square, Wifi, WifiOff, Activity } from 'lucide-react';

export function BotControls() {
  const { isRunning, isConnected, config } = useTradingStore();
  const { startBot, stopBot } = useTradingSocket();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Bot Control
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={isConnected ? 'default' : 'destructive'} className="text-xs">
              {isConnected ? (
                <><Wifi className="h-3 w-3 mr-1" /> Live</>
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
              Watchlist: {config.watchlist.length} stocks | Timeframe: {config.timeframe}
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
                disabled={!isConnected}
              />
            </div>
            {!isRunning ? (
              <Button
                size="sm"
                onClick={startBot}
                disabled={!isConnected}
                className="gap-1"
              >
                <Play className="h-3 w-3" /> Start
              </Button>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                onClick={stopBot}
                className="gap-1"
              >
                <Square className="h-3 w-3" /> Stop
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
