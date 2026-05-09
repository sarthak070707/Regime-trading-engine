'use client';

import { useState } from 'react';
import { useTradingStore } from '@/lib/trading-store';
import { useTradingSocket } from '@/hooks/use-trading-socket';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Settings, Save, Plus, X } from 'lucide-react';

const AVAILABLE_SYMBOLS = [
  'RPOWER', 'YESBANK', 'SUZLON', 'IFCI', 'NMDC',
  'TATASTEEL', 'SBIN', 'HDFCBANK', 'RELIANCE', 'INFY',
  'WIPRO', 'ADANIENT', 'BANKBARODA', 'PNB', 'IDFCFIRSTB',
];

export function ConfigPanel() {
  const { config } = useTradingStore();
  const { updateConfig, updateWatchlist } = useTradingSocket();
  const [localConfig, setLocalConfig] = useState(config);
  const [newSymbol, setNewSymbol] = useState('');

  const handleSave = () => {
    updateConfig(localConfig);
  };

  const addSymbol = () => {
    const sym = newSymbol.trim().toUpperCase();
    if (sym && !localConfig.watchlist.includes(sym)) {
      const newWatchlist = [...localConfig.watchlist, sym];
      setLocalConfig({ ...localConfig, watchlist: newWatchlist });
      updateWatchlist(newWatchlist);
    }
    setNewSymbol('');
  };

  const removeSymbol = (sym: string) => {
    const newWatchlist = localConfig.watchlist.filter(s => s !== sym);
    setLocalConfig({ ...localConfig, watchlist: newWatchlist });
    updateWatchlist(newWatchlist);
  };

  const addFromAvailable = (sym: string) => {
    if (!localConfig.watchlist.includes(sym)) {
      const newWatchlist = [...localConfig.watchlist, sym];
      setLocalConfig({ ...localConfig, watchlist: newWatchlist });
      updateWatchlist(newWatchlist);
    }
  };

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Settings className="h-4 w-4" />
          Configuration
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Risk Settings */}
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Risk Management</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Capital (₹)</Label>
              <Input
                type="number"
                value={localConfig.capital}
                onChange={(e) => setLocalConfig({ ...localConfig, capital: Number(e.target.value) })}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Risk Per Trade (%)</Label>
              <Input
                type="number"
                step="0.5"
                value={localConfig.riskPerTrade}
                onChange={(e) => setLocalConfig({ ...localConfig, riskPerTrade: Number(e.target.value) })}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Daily Loss Limit (%)</Label>
              <Input
                type="number"
                step="0.5"
                value={localConfig.dailyLossLimit}
                onChange={(e) => setLocalConfig({ ...localConfig, dailyLossLimit: Number(e.target.value) })}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Max Open Trades</Label>
              <Input
                type="number"
                value={localConfig.maxOpenTrades}
                onChange={(e) => setLocalConfig({ ...localConfig, maxOpenTrades: Number(e.target.value) })}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Target Ratio (R:R)</Label>
              <Input
                type="number"
                step="0.5"
                value={localConfig.targetRatio}
                onChange={(e) => setLocalConfig({ ...localConfig, targetRatio: Number(e.target.value) })}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Square-off Time</Label>
              <Input
                type="time"
                value={localConfig.squareOffTime}
                onChange={(e) => setLocalConfig({ ...localConfig, squareOffTime: e.target.value })}
                className="h-8 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Watchlist */}
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Watchlist</p>
          <div className="flex flex-wrap gap-1.5">
            {localConfig.watchlist.map((sym) => (
              <Badge key={sym} variant="secondary" className="text-xs gap-1 pr-1">
                {sym}
                <button onClick={() => removeSymbol(sym)} className="hover:text-destructive">
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add symbol..."
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && addSymbol()}
              className="h-8 text-sm"
            />
            <Button size="sm" variant="outline" onClick={addSymbol} className="h-8 px-2">
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Quick add:</p>
            <div className="flex flex-wrap gap-1">
              {AVAILABLE_SYMBOLS.filter(s => !localConfig.watchlist.includes(s)).map((sym) => (
                <button
                  key={sym}
                  onClick={() => addFromAvailable(sym)}
                  className="text-xs px-2 py-0.5 rounded border border-border/50 hover:bg-accent/50 transition-colors"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Button onClick={handleSave} className="w-full gap-2" size="sm">
          <Save className="h-3.5 w-3.5" /> Save Configuration
        </Button>
      </CardContent>
    </Card>
  );
}
