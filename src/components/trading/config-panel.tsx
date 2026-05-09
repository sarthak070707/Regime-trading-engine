'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTradingStore } from '@/lib/trading-store';
import { useTradingBot } from '@/hooks/use-trading-bot';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Settings, Save, Plus, X, Radio, Database, Search, Loader2, CheckCircle2, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';

// Full list of known NSE symbols (synced with backend)
const NSE_SYMBOLS: Record<string, string> = {
  // Blue Chip / Large Cap
  RELIANCE: 'Reliance Industries',
  HDFCBANK: 'HDFC Bank',
  ICICIBANK: 'ICICI Bank',
  INFY: 'Infosys',
  TCS: 'Tata Consultancy',
  SBIN: 'State Bank of India',
  KOTAKBANK: 'Kotak Mahindra Bank',
  AXISBANK: 'Axis Bank',
  BAJFINANCE: 'Bajaj Finance',
  MARUTI: 'Maruti Suzuki',
  // IT & Technology
  WIPRO: 'Wipro',
  HCLTECH: 'HCL Technologies',
  TECHM: 'Tech Mahindra',
  LT: 'Larsen & Toubro',
  // Energy & Power
  ADANIENT: 'Adani Enterprises',
  ONGC: 'Oil & Natural Gas Corp',
  NTPC: 'NTPC Ltd',
  POWERGRID: 'Power Grid Corp',
  RPOWER: 'Reliance Power',
  // Metals & Mining
  TATASTEEL: 'Tata Steel',
  HINDALCO: 'Hindalco Industries',
  NMDC: 'NMDC Ltd',
  // Pharma & Healthcare
  SUNPHARMA: 'Sun Pharma',
  DRREDDY: "Dr Reddy's Labs",
  CIPLA: 'Cipla Ltd',
  DIVISLAB: "Divi's Lab",
  // FMCG & Consumer
  ITC: 'ITC Ltd',
  HINDUNILVR: 'Hindustan Unilever',
  TITAN: 'Titan Company',
  // Banking & Finance (Mid/Small)
  BANKBARODA: 'Bank of Baroda',
  PNB: 'Punjab National Bank',
  IDFCFIRSTB: 'IDFC First Bank',
  YESBANK: 'Yes Bank',
  IFCI: 'IFCI Ltd',
  // Auto
  ASHOKLEY: 'Ashok Leyland',
  TATAMOTORS: 'Tata Motors',
  // Telecom & Insurance
  BHARTIARTL: 'Bharti Airtel',
  SBILIFE: 'SBI Life Insurance',
  HDFCLIFE: 'HDFC Life',
  // High Beta / Momentum
  SUZLON: 'Suzlon Energy',
};

// Categorized for quick add
const SYMBOL_CATEGORIES = {
  'Blue Chip': ['RELIANCE', 'HDFCBANK', 'INFY', 'TCS', 'ICICIBANK', 'SBIN', 'KOTAKBANK', 'BAJFINANCE'],
  'Mid Cap': ['TATASTEEL', 'WIPRO', 'AXISBANK', 'SUNPHARMA', 'HCLTECH', 'MARUTI', 'ADANIENT', 'LT', 'HINDALCO'],
  'Energy & Power': ['ONGC', 'NTPC', 'POWERGRID', 'RPOWER'],
  'Pharma & FMCG': ['DRREDDY', 'CIPLA', 'DIVISLAB', 'ITC', 'HINDUNILVR', 'TITAN'],
  'Auto & Telecom': ['ASHOKLEY', 'TATAMOTORS', 'BHARTIARTL'],
  'Insurance & Finance': ['SBILIFE', 'HDFCLIFE', 'IFCI'],
  'High Beta': ['YESBANK', 'SUZLON', 'NMDC', 'BANKBARODA', 'PNB', 'IDFCFIRSTB'],
};

const TIMEFRAMES = ['5m', '15m'] as const;
type Timeframe = typeof TIMEFRAMES[number];

// Validate if a custom symbol exists on Yahoo Finance
async function validateSymbol(symbol: string): Promise<{ valid: boolean; name?: string; price?: number }> {
  try {
    const res = await fetch(`/api/bot/validate-symbol?symbol=${encodeURIComponent(symbol)}`);
    if (res.ok) {
      const data = await res.json();
      return data;
    }
  } catch {}
  return { valid: false };
}

export function ConfigPanel() {
  const { config } = useTradingStore();
  const { updateConfig, updateWatchlist } = useTradingBot();
  const [localConfig, setLocalConfig] = useState(config);
  const [newSymbol, setNewSymbol] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{ valid: boolean; name?: string } | null>(null);
  const [addedSymbols, setAddedSymbols] = useState<Record<string, string>>({}); // custom symbols added this session

  // Sync with store
  useEffect(() => {
    setLocalConfig(config);
  }, [config]);

  // Debounced validation for custom symbols
  useEffect(() => {
    if (!newSymbol || newSymbol.length < 2) {
      setValidationResult(null);
      return;
    }

    const sym = newSymbol.trim().toUpperCase();

    // If it's a known symbol, no need to validate
    if (NSE_SYMBOLS[sym] || addedSymbols[sym]) {
      setValidationResult({ valid: true, name: NSE_SYMBOLS[sym] || addedSymbols[sym] });
      return;
    }

    // Validate custom symbols via API
    const timer = setTimeout(async () => {
      setIsValidating(true);
      const result = await validateSymbol(sym);
      setValidationResult(result);
      setIsValidating(false);
    }, 600);

    return () => clearTimeout(timer);
  }, [newSymbol, addedSymbols]);

  const handleSave = () => {
    updateConfig(localConfig);
  };

  const addSymbol = (customName?: string) => {
    const sym = newSymbol.trim().toUpperCase();
    if (!sym || localConfig.watchlist.includes(sym)) return;

    // Known symbol or validated custom symbol
    const isKnown = !!(NSE_SYMBOLS[sym] || addedSymbols[sym]);
    const isValid = isKnown || validationResult?.valid;

    if (isValid) {
      const name = NSE_SYMBOLS[sym] || addedSymbols[sym] || customName || validationResult?.name || sym;
      if (!NSE_SYMBOLS[sym] && !addedSymbols[sym]) {
        setAddedSymbols(prev => ({ ...prev, [sym]: name }));
      }
      const newWatchlist = [...localConfig.watchlist, sym];
      setLocalConfig({ ...localConfig, watchlist: newWatchlist });
      updateWatchlist(newWatchlist);
    }
    setNewSymbol('');
    setValidationResult(null);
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

  // Get display name for any symbol
  const getSymbolName = (sym: string) => NSE_SYMBOLS[sym] || addedSymbols[sym] || sym;

  const sym = newSymbol.trim().toUpperCase();
  const isKnown = !!(NSE_SYMBOLS[sym] || addedSymbols[sym]);
  const canAdd = sym.length >= 2 &&
    !localConfig.watchlist.includes(sym) &&
    (isKnown || validationResult?.valid) &&
    !isValidating;
  const isCustom = sym.length >= 2 && !isKnown;

  return (
    <Card className="border-border/50 overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Settings className="h-4 w-4" />
          Configuration
          <Badge variant="outline" className="text-xs gap-1 ml-auto bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
            <Radio className="h-3 w-3" /> Live Data
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 overflow-y-auto max-h-[calc(100vh-280px)]">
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
                <span className="text-muted-foreground hidden sm:inline">({getSymbolName(sym).split(' ')[0]})</span>
                <button onClick={() => removeSymbol(sym)} className="hover:text-destructive">
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>

          {/* Custom Symbol Input */}
          <div className="space-y-1.5">
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <Input
                  placeholder="Type ANY NSE symbol (e.g. TATAMOTORS)..."
                  value={newSymbol}
                  onChange={(e) => {
                    setNewSymbol(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
                    setValidationResult(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canAdd) addSymbol();
                  }}
                  className="h-8 text-sm pr-8"
                />
                {isValidating && (
                  <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                )}
                {!isValidating && isCustom && validationResult?.valid && (
                  <CheckCircle2 className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-500" />
                )}
                {!isValidating && isCustom && validationResult && !validationResult.valid && sym.length >= 2 && (
                  <AlertCircle className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-red-400" />
                )}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => addSymbol()}
                className="h-8 px-3 gap-1"
                disabled={!canAdd}
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
            {/* Validation feedback */}
            {isCustom && isValidating && (
              <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" /> Checking {sym}.NS on Yahoo Finance...
              </p>
            )}
            {isCustom && !isValidating && validationResult?.valid && validationResult.name && (
              <p className="text-[10px] text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Found: {validationResult.name}
              </p>
            )}
            {isCustom && !isValidating && validationResult && !validationResult.valid && sym.length >= 2 && (
              <p className="text-[10px] text-red-500 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" /> Symbol not found on NSE. Check the symbol and try again.
              </p>
            )}
            {isKnown && sym && !localConfig.watchlist.includes(sym) && (
              <p className="text-[10px] text-muted-foreground">{getSymbolName(sym)}</p>
            )}
            {localConfig.watchlist.includes(sym) && sym && (
              <p className="text-[10px] text-amber-600">Already in watchlist</p>
            )}
          </div>

          {/* Quick Add Categories — collapsible, properly clipped */}
          <QuickAddCategories watchlist={localConfig.watchlist} onAdd={addFromAvailable} />

          {/* Save — always visible, never overlapped */}
          <Button onClick={handleSave} className="w-full gap-2" size="sm">
            <Save className="h-3.5 w-3.5" /> Save Configuration
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** Collapsible quick-add section — shows first 2 categories, expand for rest */
function QuickAddCategories({ watchlist, onAdd }: { watchlist: string[]; onAdd: (sym: string) => void }) {
  const [expanded, setExpanded] = useState(false);

  const entries = Object.entries(SYMBOL_CATEGORIES).filter(
    ([, symbols]) => symbols.filter(s => !watchlist.includes(s)).length > 0
  );

  if (entries.length === 0) return null;

  const visible = expanded ? entries : entries.slice(0, 2);
  const hasMore = entries.length > 2;

  return (
    <div className="border border-border/40 rounded-md overflow-hidden">
      <div
        className="overflow-y-auto transition-all"
        style={{ maxHeight: expanded ? 160 : 80 }}
      >
        <div className="p-2 space-y-1.5">
          {visible.map(([category, symbols]) => {
            const available = symbols.filter(s => !watchlist.includes(s));
            if (available.length === 0) return null;
            return (
              <div key={category}>
                <p className="text-[10px] text-muted-foreground mb-0.5">{category}:</p>
                <div className="flex flex-wrap gap-1">
                  {available.map((sym) => (
                    <button
                      key={sym}
                      onClick={() => onAdd(sym)}
                      className="text-[10px] px-1.5 py-0.5 rounded border border-border/50 hover:bg-accent/50 transition-colors"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {hasMore && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="w-full flex items-center justify-center gap-1 py-1.5 text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-t border-border/40"
        >
          {expanded ? (
            <>Less <ChevronUp className="h-3 w-3" /></>
          ) : (
            <>{entries.length - 2} more categories <ChevronDown className="h-3 w-3" /></>
          )}
        </button>
      )}
    </div>
  );
}
