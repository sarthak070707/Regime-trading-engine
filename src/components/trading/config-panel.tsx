'use client';

import { useState, useEffect } from 'react';
import { useTradingStore } from '@/lib/trading-store';
import { useTradingBot } from '@/hooks/use-trading-bot';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Settings, Save, Plus, X, Radio, Database } from 'lucide-react';

const NSE_SYMBOLS: Record<string, string> = {
  RELIANCE: 'Reliance Industries',
  SBIN: 'State Bank of India',
  TATASTEEL: 'Tata Steel',
  HDFCBANK: 'HDFC Bank',
  INFY: 'Infosys',
  WIPRO: 'Wipro',
  ICICIBANK: 'ICICI Bank',
  TCS: 'Tata Consultancy',
  AXISBANK: 'Axis Bank',
  KOTAKBANK: 'Kotak Mahindra Bank',
  ADANIENT: 'Adani Enterprises',
  BAJFINANCE: 'Bajaj Finance',
  MARUTI: 'Maruti Suzuki',
  SUNPHARMA: 'Sun Pharma',
  HCLTECH: 'HCL Technologies',
  RPOWER: 'Reliance Power',
  YESBANK: 'Yes Bank',
  SUZLON: 'Suzlon Energy',
  IFCI: 'IFCI Ltd',
  NMDC: 'NMDC Ltd',
  BANKBARODA: 'Bank of Baroda',
  PNB: 'Punjab National Bank',
  IDFCFIRSTB: 'IDFC First Bank',
};

const AVAILABLE_SYMBOLS = Object.keys(NSE_SYMBOLS);

// Categorized for quick add
const SYMBOL_CATEGORIES = {
  'Blue Chip': ['RELIANCE', 'HDFCBANK', 'INFY', 'TCS', 'ICICIBANK', 'SBIN', 'KOTAKBANK', 'BAJFINANCE'],
  'Mid Cap': ['TATASTEEL', 'WIPRO', 'AXISBANK', 'SUNPHARMA', 'HCLTECH', 'MARUTI', 'ADANIENT'],
  'High Beta': ['RPOWER', 'YESBANK', 'SUZLON', 'IFCI', 'NMDC', 'BANKBARODA', 'PNB', 'IDFCFIRSTB'],
};

const TIMEFRAMES = ['5m', '15m'] as const;
type Timeframe = typeof TIMEFRAMES[number];

export function ConfigPanel() {
  const { config } = useTradingStore();
  const { updateConfig, updateWatchlist } = useTradingBot();
  const [localConfig, setLocalConfig] = useState(config);
  const [newSymbol, setNewSymbol] = useState('');

  // Sync with store
  useEffect(() => {
    setLocalConfig(config);
  }, [config]);

  const handleSave = () => {
    updateConfig(localConfig);
  };

  const addSymbol = () => {
    const sym = newSymbol.trim().toUpperCase();
    if (sym && !localConfig.watchlist.includes(sym) && NSE_SYMBOLS[sym]) {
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

  const setTimeframe = (tf: Timeframe) => {
    setLocalConfig({ ...localConfig, timeframe: tf });
  };

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Settings className="h-4 w-4" />
          Configuration
          <Badge variant="outline" className="text-xs gap-1 ml-auto bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
            <Radio className="h-3 w-3" /> Live Data
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Data Source Indicator */}
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/40 border border-border/50">
          <Database className="h-4 w-4 text-sky-600" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium">Yahoo Finance (NSE)</p>
            <p className="text-[10px] text-muted-foreground">Real-time market data via Yahoo Finance v8 API</p>
          </div>
          <Badge variant="outline" className="text-[10px] gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Active
          </Badge>
        </div>

        {/* Timeframe Toggle */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Timeframe</p>
          <div className="flex gap-2">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${
                  localConfig.timeframe === tf
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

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
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            NSE Watchlist ({localConfig.watchlist.length} stocks)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {localConfig.watchlist.map((sym) => (
              <Badge key={sym} variant="secondary" className="text-xs gap-1 pr-1">
                {sym}
                <span className="text-muted-foreground hidden sm:inline">({NSE_SYMBOLS[sym]?.split(' ')[0]})</span>
                <button onClick={() => removeSymbol(sym)} className="hover:text-destructive">
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add NSE symbol..."
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && addSymbol()}
              className="h-8 text-sm"
            />
            <Button size="sm" variant="outline" onClick={addSymbol} className="h-8 px-2" disabled={!NSE_SYMBOLS[newSymbol]}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
          <ScrollArea className="max-h-48">
            <div className="space-y-2">
              {Object.entries(SYMBOL_CATEGORIES).map(([category, symbols]) => (
                <div key={category}>
                  <p className="text-xs text-muted-foreground mb-1">{category}:</p>
                  <div className="flex flex-wrap gap-1">
                    {symbols.filter(s => !localConfig.watchlist.includes(s)).map((sym) => (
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
              ))}
            </div>
          </ScrollArea>
        </div>

        <Button onClick={handleSave} className="w-full gap-2" size="sm">
          <Save className="h-3.5 w-3.5" /> Save Configuration
        </Button>
      </CardContent>
    </Card>
  );
}
