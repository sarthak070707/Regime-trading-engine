'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { ShieldAlert, XCircle, Ban, Clock, AlertTriangle } from 'lucide-react';
import type { TradeRejection, RejectionReason } from '@/lib/trading-store';

const reasonConfig: Record<RejectionReason, { icon: typeof ShieldAlert; color: string; bg: string; label: string }> = {
  REGIME_BLOCKED: { icon: ShieldAlert, color: 'text-red-500', bg: 'bg-red-50', label: 'Regime Blocked' },
  SESSION_BLOCKED: { icon: Clock, color: 'text-orange-600', bg: 'bg-orange-50', label: 'Session Blocked' },
  ADX_TOO_LOW: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50', label: 'ADX Too Low' },
  ATR_TOO_LOW: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50', label: 'ATR Too Low' },
  CANDLE_BODY_WEAK: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50', label: 'Weak Candle' },
  VWAP_OVEREXTENDED: { icon: AlertTriangle, color: 'text-red-500', bg: 'bg-red-50', label: 'VWAP Overextended' },
  ORB_INSIDE_RANGE: { icon: Ban, color: 'text-orange-600', bg: 'bg-orange-50', label: 'Inside ORB Range' },
  COOLDOWN_ACTIVE: { icon: Clock, color: 'text-slate-500', bg: 'bg-slate-50', label: 'Cooldown Active' },
  MAX_TRADES_REACHED: { icon: XCircle, color: 'text-slate-500', bg: 'bg-slate-50', label: 'Max Trades' },
  DAILY_LOSS_EXCEEDED: { icon: XCircle, color: 'text-red-500', bg: 'bg-red-50', label: 'Daily Loss Limit' },
  EXISTING_TRADE: { icon: Ban, color: 'text-slate-500', bg: 'bg-slate-50', label: 'Existing Trade' },
  NEUTRAL_SIGNAL: { icon: ShieldAlert, color: 'text-amber-600', bg: 'bg-amber-50', label: 'Neutral Signal' },
  INSUFFICIENT_CONDITIONS: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50', label: 'Insufficient Conditions' },
  POSITION_SIZE_ZERO: { icon: XCircle, color: 'text-red-500', bg: 'bg-red-50', label: 'Zero Position Size' },
};

function RejectionEntry({ rejection }: { rejection: TradeRejection }) {
  const config = reasonConfig[rejection.reason] || reasonConfig.REGIME_BLOCKED;
  const Icon = config.icon;
  const time = new Date(rejection.timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="flex items-start gap-2 py-1.5 px-2 rounded hover:bg-accent/30 text-xs">
      <Icon className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${config.color}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${config.color} ${config.bg}`}>
            {config.label}
          </Badge>
          <span className="font-medium">{rejection.stock}</span>
          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${
            rejection.intendedDirection === 'BUY' ? 'text-emerald-600 bg-emerald-50' : 'text-red-500 bg-red-50'
          }`}>
            {rejection.intendedDirection}
          </Badge>
          <span className="text-muted-foreground">{time}</span>
        </div>
        <p className="mt-0.5 text-muted-foreground break-all">{rejection.description}</p>
        {rejection.blockingFilter && (
          <p className="text-[10px] text-red-500/80 mt-0.5">
            Blocked by: {rejection.blockingFilter} {rejection.regimeState ? `(${rejection.regimeState.replace(/_/g, ' ')})` : ''}
          </p>
        )}
      </div>
    </div>
  );
}

export function TradeRejections() {
  const { tradeRejections } = useTradingStore();

  // Group rejections by reason for summary
  const reasonCounts = tradeRejections.reduce((acc, r) => {
    acc[r.reason] = (acc[r.reason] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const topReasons = Object.entries(reasonCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" />
          Trade Rejections
          <Badge variant="outline" className="text-xs ml-auto">
            {tradeRejections.length} rejected
          </Badge>
        </CardTitle>
        {/* Top rejection reasons */}
        {topReasons.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {topReasons.map(([reason, count]) => {
              const config = reasonConfig[reason as RejectionReason] || reasonConfig.REGIME_BLOCKED;
              return (
                <Badge key={reason} variant="outline" className={`text-[9px] px-1.5 py-0 h-4 ${config.bg} ${config.color}`}>
                  {config.label}: {count}
                </Badge>
              );
            })}
          </div>
        )}
      </CardHeader>
      <CardContent className="p-1">
        <ScrollArea className="h-[250px]">
          {tradeRejections.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
              <ShieldAlert className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No trade rejections yet</p>
              <p className="text-xs">Rejected trades will appear here with reasons</p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {tradeRejections.map((rejection) => (
                <RejectionEntry key={rejection.id} rejection={rejection} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
