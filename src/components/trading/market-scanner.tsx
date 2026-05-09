'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { BarChart3, Radio, TrendingUp, TrendingDown, Zap, Eye, Target, AlertTriangle, ShieldAlert, Activity, Gauge, Filter, X } from 'lucide-react';
import type { StockQuoteWithIndicators, SignalStrength, RegimeState, RegimeFilterResult, RegimeInfo } from '@/lib/trading-store';
import { useState } from 'react';

const NSE_NAMES: Record<string, string> = {
  RELIANCE: 'Reliance Industries', SBIN: 'State Bank of India', TATASTEEL: 'Tata Steel',
  HDFCBANK: 'HDFC Bank', INFY: 'Infosys', WIPRO: 'Wipro', ICICIBANK: 'ICICI Bank',
  TCS: 'Tata Consultancy', AXISBANK: 'Axis Bank', KOTAKBANK: 'Kotak Mahindra',
  ADANIENT: 'Adani Enterprises', BAJFINANCE: 'Bajaj Finance', MARUTI: 'Maruti Suzuki',
  SUNPHARMA: 'Sun Pharma', HCLTECH: 'HCL Technologies', RPOWER: 'Reliance Power',
  YESBANK: 'Yes Bank', SUZLON: 'Suzlon Energy', IFCI: 'IFCI Ltd', NMDC: 'NMDC Ltd',
  BANKBARODA: 'Bank of Baroda', PNB: 'PNB', IDFCFIRSTB: 'IDFC First Bank',
  TECHM: 'Tech Mahindra', LT: 'L&T', ONGC: 'ONGC', NTPC: 'NTPC',
  POWERGRID: 'Power Grid', HINDALCO: 'Hindalco', DRREDDY: "Dr Reddy's",
  CIPLA: 'Cipla', ITC: 'ITC', HINDUNILVR: 'Hindustan Unilever', TITAN: 'Titan',
  ASHOKLEY: 'Ashok Leyland', BHARTIARTL: 'Bharti Airtel', TATAMOTORS: 'Tata Motors',
  BAJAJFINSV: 'Bajaj Finserv', HINDZINC: 'Hindustan Zinc',
};

// ============================================================
// REGIME STATE STYLING — 6 states with colors and icons
// ============================================================

const regimeConfig: Record<RegimeState, { label: string; color: string; bg: string; icon: string; description: string }> = {
  TRENDING: { label: 'TRENDING', color: 'text-emerald-600', bg: 'bg-emerald-500/15 border-emerald-500/30', icon: '📈', description: 'All filters pass — trade allowed' },
  CHOPPY: { label: 'CHOPPY', color: 'text-amber-600', bg: 'bg-amber-500/15 border-amber-500/30', icon: '〰️', description: 'ADX low or weak candles — sideways' },
  LOW_VOLATILITY: { label: 'LOW VOL', color: 'text-slate-500', bg: 'bg-slate-500/15 border-slate-500/30', icon: '😴', description: 'ATR too low — dead stock' },
  OPENING_VOLATILITY: { label: 'OPENING', color: 'text-orange-600', bg: 'bg-orange-500/15 border-orange-500/30', icon: '⚡', description: 'Before 9:30 IST — chaotic open' },
  LUNCH_SESSION: { label: 'LUNCH', color: 'text-purple-600', bg: 'bg-purple-500/15 border-purple-500/30', icon: '🍽️', description: '12:00-13:30 IST — no momentum' },
  OVEREXTENDED: { label: 'OVEREXT', color: 'text-red-600', bg: 'bg-red-500/15 border-red-500/30', icon: '🚀', description: 'Too far from VWAP — chasing' },
};

// ============================================================
// REGIME DEBUG PANEL — Full transparency for each stock
// ============================================================

function RegimeDebugPanel({ regimeInfo, onClose }: { regimeInfo: RegimeInfo; onClose: () => void }) {
  if (!regimeInfo) return null;

  const config = regimeConfig[regimeInfo.regime] || regimeConfig.CHOPPY;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-card border border-border rounded-lg shadow-xl max-w-md w-full mx-4 p-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <span className="font-semibold text-sm">Regime Debug</span>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded-md">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Regime State Header */}
        <div className={`p-3 rounded-md border mb-3 ${config.bg}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-lg">{config.icon}</span>
              <div>
                <span className={`font-bold text-sm ${config.color}`}>{config.label}</span>
                <p className="text-[11px] text-muted-foreground">{config.description}</p>
              </div>
            </div>
            <div className="text-right">
              <div className="flex items-center gap-1">
                <Gauge className="h-3 w-3 text-muted-foreground" />
                <span className={`font-mono font-bold text-sm ${regimeInfo.qualityScore >= 70 ? 'text-emerald-600' : regimeInfo.qualityScore >= 40 ? 'text-amber-600' : 'text-red-500'}`}>
                  {regimeInfo.qualityScore}
                </span>
              </div>
              <span className="text-[9px] text-muted-foreground">quality score</span>
            </div>
          </div>
          {regimeInfo.summary && (
            <p className="text-[11px] mt-2 text-muted-foreground border-t border-border/30 pt-2">{regimeInfo.summary}</p>
          )}
        </div>

        {/* Filter Status Grid */}
        <div className="space-y-1.5 mb-3">
          <div className="flex items-center gap-1 mb-1">
            <Activity className="h-3 w-3 text-muted-foreground" />
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Filter Status</span>
          </div>
          {regimeInfo.filters.map((filter) => (
            <FilterStatusRow key={filter.filter} filter={filter} />
          ))}
        </div>

        {/* Session & ORB Info */}
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="p-2 rounded-md bg-muted/50">
            <span className="text-muted-foreground">Session</span>
            <p className="font-medium">{regimeInfo.session.replace('_', ' ')}</p>
          </div>
          <div className="p-2 rounded-md bg-muted/50">
            <span className="text-muted-foreground">Can Trade</span>
            <p className={`font-medium ${regimeInfo.canTrade ? 'text-emerald-600' : 'text-red-500'}`}>
              {regimeInfo.canTrade ? '✅ YES' : `⛔ NO (${regimeInfo.blockingFilter})`}
            </p>
          </div>
          {regimeInfo.openingRange && regimeInfo.openingRange.ready && (
            <div className="col-span-2 p-2 rounded-md bg-muted/50">
              <span className="text-muted-foreground">Opening Range</span>
              <p className="font-mono font-medium">₹{regimeInfo.openingRange.low.toFixed(2)} — ₹{regimeInfo.openingRange.high.toFixed(2)} (range: ₹{regimeInfo.openingRange.range.toFixed(2)})</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterStatusRow({ filter }: { filter: RegimeFilterResult }) {
  const filterLabels: Record<string, string> = {
    TIME_SESSION: '🕐 Time/Session',
    ADX_TREND: '📊 ADX Trend',
    ATR_EXPANSION: '📉 ATR Expansion',
    CANDLE_BODY: '🕯️ Candle Body',
    VWAP_DISTANCE: '📏 VWAP Distance',
    ORB: '🔓 Opening Range',
  };

  return (
    <div className={`flex items-center gap-2 p-1.5 rounded-md text-[11px] ${filter.passed ? 'bg-emerald-500/5' : 'bg-red-500/5'}`}>
      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${filter.passed ? 'bg-emerald-500/20 text-emerald-600' : 'bg-red-500/20 text-red-500'}`}>
        {filter.passed ? '✓' : '✗'}
      </span>
      <span className="font-medium min-w-[100px]">{filterLabels[filter.filter] || filter.filter}</span>
      {filter.value !== undefined && (
        <span className="font-mono text-muted-foreground">
          {filter.value.toFixed(filter.value > 10 ? 1 : 2)}
        </span>
      )}
      {filter.threshold !== undefined && filter.value !== undefined && (
        <span className="text-muted-foreground">
          ({filter.value >= filter.threshold ? '≥' : '<'} {filter.threshold})
        </span>
      )}
      <span className={`flex-1 text-right ${filter.passed ? 'text-emerald-600' : 'text-red-500'}`}>
        {filter.passed ? 'PASS' : 'FAIL'}
      </span>
    </div>
  );
}

function SparklineSVG({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 80;
  const h = 28;
  const step = w / (data.length - 1);

  const points = data.map((v, i) => `${i * step},${h - ((v - min) / range) * h}`).join(' ');
  const areaPoints = `0,${h} ${points} ${w},${h}`;

  return (
    <svg width={w} height={h} className="shrink-0">
      <polygon points={areaPoints} fill={positive ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)'} />
      <polyline points={points} fill="none" stroke={positive ? '#10b981' : '#ef4444'} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function RSIArcGauge({ value }: { value: number }) {
  const radius = 16;
  const circumference = Math.PI * radius;
  const percent = Math.max(0, Math.min(100, value));
  const dashOffset = circumference - (percent / 100) * circumference;

  let color = '#f59e0b';
  if (value >= 55 && value <= 70) color = '#10b981';
  else if (value > 70) color = '#ef4444';
  else if (value < 30) color = '#10b981';

  return (
    <div className="relative w-12 h-7 flex items-end justify-center">
      <svg width="40" height="22" viewBox="0 0 40 22">
        <path d="M 4 20 A 16 16 0 0 1 36 20" fill="none" stroke="currentColor" className="text-muted/30" strokeWidth="3" strokeLinecap="round" />
        <path d="M 4 20 A 16 16 0 0 1 36 20" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${circumference}`} strokeDashoffset={dashOffset} style={{ transition: 'stroke-dashoffset 0.5s ease' }} />
      </svg>
      <span className="absolute -bottom-0 text-[10px] font-mono font-medium" style={{ color }}>{value.toFixed(0)}</span>
    </div>
  );
}

function VolumeBar({ current, avg }: { current: number; avg: number }) {
  const avgNorm = Math.max(avg, 1);
  const currentPct = Math.min(200, (current / avgNorm) * 100);
  const isSpike = current > avg * 1.1;

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${isSpike ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, currentPct / 2)}%` }} />
      </div>
      <span className={`text-[10px] font-mono ${isSpike ? 'text-amber-600 font-medium' : 'text-muted-foreground'}`}>
        {(current / 1000000).toFixed(1)}M
      </span>
    </div>
  );
}

const strengthConfig: Record<SignalStrength, { label: string; color: string; bg: string }> = {
  STRONG: { label: 'STRONG', color: 'text-emerald-700', bg: 'bg-emerald-500/15 border-emerald-500/30' },
  MODERATE: { label: 'MODERATE', color: 'text-amber-700', bg: 'bg-amber-500/15 border-amber-500/30' },
  WEAK: { label: 'WEAK', color: 'text-muted-foreground', bg: 'bg-muted/50 border-border/50' },
};

function StockCard({ stock }: { stock: StockQuoteWithIndicators }) {
  const { quotes, recentSignals, scanResults, activeTrades, recentExitSignals } = useTradingStore();
  const [showRegimeDebug, setShowRegimeDebug] = useState(false);
  const quote = quotes.find(q => q.symbol === stock.symbol);
  const name = NSE_NAMES[stock.symbol] || stock.symbol;
  const isPositive = quote ? quote.change >= 0 : true;

  const signal = recentSignals.find(s => s.stock === stock.symbol);
  const signalStrength = stock.signalStrength || signal?.strength;
  const signalType = stock.signalType || signal?.signalType;
  const shouldOpenTrade = stock.shouldOpenTrade ?? signal?.shouldOpenTrade;

  // Regime info from stock or signal
  const regimeInfo = stock.regimeInfo ?? signal?.regimeInfo ?? null;
  const openingRange = stock.openingRange ?? regimeInfo?.openingRange ?? null;

  // Check if there's an active trade for this stock
  const hasActiveTrade = activeTrades.some(t => t.stock === stock.symbol);

  // Get exit signal for this stock
  const exitSignal = stock.exitSignal || recentExitSignals.find(es => es.stock === stock.symbol);

  // Get scan result for condition counts
  const scanResult = scanResults.find(r => r.symbol === stock.symbol);
  const buyConditionsMet = scanResult?.buyConditions?.length ?? 0;
  const sellConditionsMet = scanResult?.sellConditions?.length ?? 0;
  const scanReason = scanResult?.reason ?? '';

  const recentCloses = stock.recentCloses;
  const maxConditions = Math.max(buyConditionsMet, sellConditionsMet);

  // Regime badge — 6 states
  const regimeState = regimeInfo?.regime || null;
  const regimeStyle = regimeState ? regimeConfig[regimeState]?.bg || '' : '';
  const regimeLabel = regimeState ? regimeConfig[regimeState]?.label || regimeState : '';
  const regimeIcon = regimeState ? regimeConfig[regimeState]?.icon || '' : '';

  return (
    <>
      <div className={`p-3 rounded-lg border transition-colors cursor-pointer ${
        exitSignal?.urgency === 'IMMEDIATE'
          ? 'border-red-500/40 bg-red-500/5 ring-1 ring-red-500/20'
          : exitSignal?.urgency === 'WARNING'
            ? 'border-amber-500/30 bg-amber-500/5'
            : hasActiveTrade
              ? signalType === 'BUY'
                ? 'border-emerald-500/40 bg-emerald-500/8 ring-1 ring-emerald-500/20'
                : signalType === 'SELL'
                  ? 'border-red-500/40 bg-red-500/8 ring-1 ring-red-500/20'
                  : 'border-amber-500/30 bg-amber-500/5 ring-1 ring-amber-500/20'
              : signalType
                ? signalType === 'BUY'
                  ? 'border-emerald-500/25 bg-emerald-500/4 hover:border-emerald-500/45'
                  : signalType === 'SELL'
                    ? 'border-red-500/25 bg-red-500/4 hover:border-red-500/45'
                    : 'border-amber-500/20 bg-amber-500/5 hover:border-amber-500/40'
                : maxConditions >= 3
                  ? 'border-amber-500/20 bg-amber-500/5 hover:border-amber-500/40'
                  : 'border-border/50 bg-card hover:border-border'
      }`}>
        {/* Header: Name + Price + Change */}
        <div className="flex items-start justify-between mb-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-sm">{stock.symbol}</span>
              {signalType && (
                <Badge
                  variant={signalType === 'BUY' ? 'default' : signalType === 'SELL' ? 'destructive' : 'outline'}
                  className={`text-[10px] px-1.5 py-0 h-4 ${
                    signalType === 'BUY' ? 'bg-emerald-600' : signalType === 'SELL' ? 'bg-red-600' : 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                  }`}
                >
                  {signalType}
                </Badge>
              )}
              {/* Regime State badge — clickable for debug */}
              {regimeState && (
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 cursor-pointer hover:opacity-80 ${regimeStyle}`}
                  onClick={() => setShowRegimeDebug(true)}
                  title="Click for regime debug info"
                >
                  <Activity className="h-2.5 w-2.5 mr-0.5" />
                  {regimeIcon} {regimeLabel}
                </Badge>
              )}
              {/* Quality Score badge */}
              {regimeInfo && (
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 cursor-pointer hover:opacity-80 ${
                    regimeInfo.qualityScore >= 70 ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' :
                    regimeInfo.qualityScore >= 40 ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' :
                    'bg-red-500/10 text-red-500 border-red-500/20'
                  }`}
                  onClick={() => setShowRegimeDebug(true)}
                  title={`Quality Score: ${regimeInfo.qualityScore}/100`}
                >
                  <Gauge className="h-2.5 w-2.5 mr-0.5" />
                  {regimeInfo.qualityScore}
                </Badge>
              )}
              {/* TRADE or WATCH badge */}
              {signalType && !exitSignal && (
                <Badge
                  variant="outline"
                  className={`text-[10px] px-1.5 py-0 h-4 ${
                    hasActiveTrade
                      ? 'bg-sky-500/15 text-sky-600 border-sky-500/30'
                      : shouldOpenTrade
                        ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                        : 'bg-muted/50 text-muted-foreground border-border/50'
                  }`}
                >
                  {hasActiveTrade ? (
                    <><Target className="h-2.5 w-2.5 mr-0.5" /> IN TRADE</>
                  ) : shouldOpenTrade ? (
                    <><Zap className="h-2.5 w-2.5 mr-0.5" /> TRADE</>
                  ) : (
                    <><Eye className="h-2.5 w-2.5 mr-0.5" /> WATCH</>
                  )}
                </Badge>
              )}
              {/* EXIT ALERT badge */}
              {exitSignal && (
                <Badge
                  variant={exitSignal.urgency === 'IMMEDIATE' ? 'destructive' : 'outline'}
                  className={`text-[10px] px-1.5 py-0 h-4 ${
                    exitSignal.urgency === 'IMMEDIATE'
                      ? 'animate-pulse'
                      : exitSignal.urgency === 'WARNING'
                        ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                        : 'bg-sky-500/15 text-sky-600 border-sky-500/30'
                  }`}
                >
                  {exitSignal.urgency === 'IMMEDIATE' ? (
                    <><AlertTriangle className="h-2.5 w-2.5 mr-0.5" /> EXIT NOW</>
                  ) : exitSignal.urgency === 'WARNING' ? (
                    <><ShieldAlert className="h-2.5 w-2.5 mr-0.5" /> CONSIDER EXIT</>
                  ) : (
                    <><Eye className="h-2.5 w-2.5 mr-0.5" /> MONITOR</>
                  )}
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">{name}</p>
          </div>
          {quote && (
            <div className="text-right shrink-0 ml-2">
              <p className="font-mono font-bold text-base leading-tight">₹{quote.price.toFixed(2)}</p>
              <div className={`flex items-center gap-0.5 text-xs font-medium ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}>
                {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                <span>{isPositive ? '+' : ''}{quote.changePercent.toFixed(2)}%</span>
              </div>
            </div>
          )}
        </div>

        {/* Sparkline + RSI Gauge Row */}
        {stock.indicators && (
          <div className="flex items-center justify-between mb-2">
            <div className="flex-1 min-w-0">
              {recentCloses && recentCloses.length >= 2 ? (
                <SparklineSVG data={recentCloses.slice(-20)} positive={isPositive} />
              ) : (
                <div className="h-7 flex items-center text-[10px] text-muted-foreground">No chart data</div>
              )}
            </div>
            <div className="shrink-0 ml-2">
              <RSIArcGauge value={stock.indicators.rsi} />
            </div>
          </div>
        )}

        {/* Indicators */}
        {stock.indicators ? (
          <div className="space-y-1.5">
            {/* Signal Strength Badge */}
            {signalStrength && signalType && (
              <div className="flex items-center gap-1.5">
                <Zap className="h-3 w-3 text-amber-500" />
                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 ${strengthConfig[signalStrength].bg} ${strengthConfig[signalStrength].color}`}>
                  {strengthConfig[signalStrength].label}
                </Badge>
              </div>
            )}

            {/* Blocking filter info */}
            {regimeInfo && !regimeInfo.canTrade && regimeInfo.blockingFilter && (
              <div className="text-[10px] text-red-500/80 font-medium">
                ⛔ {regimeInfo.blockingFilter} blocked (score: {regimeInfo.qualityScore})
              </div>
            )}

            {/* Key Indicators */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">EMA9</span>
                <span className={`font-mono font-medium ${stock.indicators.ema9 > stock.indicators.ema20 ? 'text-emerald-600' : 'text-red-500'}`}>
                  ₹{stock.indicators.ema9.toFixed(1)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">EMA20</span>
                <span className="font-mono font-medium">₹{stock.indicators.ema20.toFixed(1)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">ADX</span>
                <span className={`font-mono font-medium ${stock.indicators.adx >= 20 ? 'text-emerald-600' : stock.indicators.adx >= 15 ? 'text-amber-600' : 'text-red-500'}`}>
                  {stock.indicators.adx.toFixed(1)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">+DI/-DI</span>
                <span className={`font-mono font-medium ${stock.indicators.plusDI > stock.indicators.minusDI ? 'text-emerald-600' : 'text-red-500'}`}>
                  {stock.indicators.plusDI.toFixed(0)}/{stock.indicators.minusDI.toFixed(0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">ATR</span>
                <span className={`font-mono font-medium ${
                  (stock.indicators.vwap > 0 ? stock.indicators.atr / stock.indicators.vwap * 100 : 0) >= 0.3 ? 'text-emerald-600' : 'text-muted-foreground'
                }`}>
                  {stock.indicators.atr.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">VWAP</span>
                <span className="font-mono font-medium">
                  ₹{stock.indicators.vwap.toFixed(1)}
                </span>
              </div>
            </div>

            {/* Opening Range */}
            {openingRange && openingRange.ready && (
              <div className="text-[10px] text-muted-foreground font-mono">
                ORB: ₹{openingRange.low.toFixed(1)}–₹{openingRange.high.toFixed(1)}
              </div>
            )}

            {/* Regime Filter Quick Status — click for details */}
            {regimeInfo && regimeInfo.filters.length > 0 && (
              <div
                className="flex items-center gap-1 cursor-pointer hover:opacity-80 pt-1 border-t border-border/20"
                onClick={() => setShowRegimeDebug(true)}
                title="Click for full regime debug info"
              >
                {regimeInfo.filters.map(f => (
                  <div
                    key={f.filter}
                    className={`w-4 h-1.5 rounded-full ${f.passed ? 'bg-emerald-500' : 'bg-red-500'}`}
                    title={`${f.filter}: ${f.passed ? 'PASS' : 'FAIL'} — ${f.reason}`}
                  />
                ))}
                <span className="text-[9px] text-muted-foreground ml-1">
                  {regimeInfo.filters.filter(f => f.passed).length}/{regimeInfo.filters.length} pass
                </span>
              </div>
            )}

            {/* Volume Bar */}
            <div className="pt-1 border-t border-border/30">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[10px] text-muted-foreground">Volume vs Avg</span>
                {stock.indicators.volumeSpike && (
                  <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 bg-amber-500/10 text-amber-600 border-amber-500/20">Spike</Badge>
                )}
              </div>
              <VolumeBar current={stock.indicators.currentVolume} avg={stock.indicators.avgVolume} />
            </div>

            {/* Exit Signal Description */}
            {exitSignal && (
              <div className={`p-2 rounded-md border text-[11px] ${
                exitSignal.urgency === 'IMMEDIATE'
                  ? 'bg-red-500/10 border-red-500/30 text-red-700'
                  : exitSignal.urgency === 'WARNING'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-700'
                    : 'bg-sky-500/10 border-sky-500/30 text-sky-700'
              }`}>
                <div className="flex items-center gap-1 font-medium mb-0.5">
                  {exitSignal.urgency === 'IMMEDIATE' ? <AlertTriangle className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  Exit: {exitSignal.exitReason.replace(/_/g, ' ')}
                </div>
                <p className="text-[10px] opacity-80">{exitSignal.exitDescription.split(' | ')[0]}</p>
              </div>
            )}

            {/* Signal Readiness Bars */}
            {(buyConditionsMet > 0 || sellConditionsMet > 0) ? (
              <div className="pt-1 border-t border-border/30 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-emerald-600 w-7">BUY</span>
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${buyConditionsMet >= 4 ? 'bg-emerald-500' : buyConditionsMet >= 3 ? 'bg-amber-500' : 'bg-muted-foreground/30'}`}
                      style={{ width: `${(buyConditionsMet / 6) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground w-5 text-right">{buyConditionsMet}/6</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-red-500 w-7">SELL</span>
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${sellConditionsMet >= 4 ? 'bg-red-500' : sellConditionsMet >= 3 ? 'bg-amber-500' : 'bg-muted-foreground/30'}`}
                      style={{ width: `${(sellConditionsMet / 6) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground w-5 text-right">{sellConditionsMet}/6</span>
                </div>
                {/* Scan reason */}
                {scanReason && (
                  <p className="text-[10px] text-muted-foreground truncate pt-0.5" title={scanReason}>
                    {scanReason}
                  </p>
                )}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
            <Radio className="h-3 w-3 animate-pulse" />
            Loading live data...
          </div>
        )}
      </div>

      {/* Regime Debug Panel Modal */}
      {showRegimeDebug && regimeInfo && (
        <RegimeDebugPanel regimeInfo={regimeInfo} onClose={() => setShowRegimeDebug(false)} />
      )}
    </>
  );
}

// ============================================================
// MARKET SCANNER — Main Component
// ============================================================

export function MarketScanner() {
  const { stockQuotes, isRunning, quotes, scanResults, tradeRejections } = useTradingStore();

  // Sort stocks: BUY/SELL signals first, then NEUTRAL, then near-signals, then rest
  const sortedStocks = [...stockQuotes].sort((a, b) => {
    const aScan = scanResults.find(r => r.symbol === a.symbol);
    const bScan = scanResults.find(r => r.symbol === b.symbol);

    const getSignalPriority = (s: StockQuoteWithIndicators) => {
      if (s.signalType === 'BUY' || s.signalType === 'SELL') return 3;
      if (s.signalType === 'NEUTRAL') return 2;
      const scan = scanResults.find(r => r.symbol === s.symbol);
      if (scan && Math.max(scan.buyConditions.length, scan.sellConditions.length) >= 3) return 1;
      return 0;
    };

    const aPriority = getSignalPriority(a);
    const bPriority = getSignalPriority(b);
    if (aPriority !== bPriority) return bPriority - aPriority;
    const aMax = aScan ? Math.max(aScan.buyConditions.length, aScan.sellConditions.length) : 0;
    const bMax = bScan ? Math.max(bScan.buyConditions.length, bScan.sellConditions.length) : 0;
    return bMax - aMax;
  });

  // Count regime states
  const regimeCounts = stockQuotes.reduce((acc, s) => {
    const regime = s.regimeInfo?.regime || 'UNKNOWN';
    acc[regime] = (acc[regime] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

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
          {isRunning && stockQuotes.length > 0 && (
            <span className="text-xs text-muted-foreground ml-auto">{stockQuotes.length} stocks</span>
          )}
        </CardTitle>
        {/* Regime Distribution Bar */}
        {Object.keys(regimeCounts).length > 0 && (
          <div className="flex items-center gap-1 mt-1">
            {(['TRENDING', 'CHOPPY', 'LOW_VOLATILITY', 'OPENING_VOLATILITY', 'LUNCH_SESSION', 'OVEREXTENDED'] as RegimeState[]).map(state => {
              const count = regimeCounts[state] || 0;
              if (count === 0) return null;
              const config = regimeConfig[state];
              return (
                <Badge
                  key={state}
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 ${config.bg} ${config.color}`}
                >
                  {config.icon} {count}
                </Badge>
              );
            })}
          </div>
        )}
      </CardHeader>
      <CardContent className="p-2">
        <ScrollArea className="h-[400px]">
          {stockQuotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
              <BarChart3 className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm font-medium">No market data</p>
              <p className="text-xs mt-1">Start the bot to fetch live NSE data</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 px-1">
              {sortedStocks.map((stock) => (
                <StockCard key={stock.symbol} stock={stock} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
