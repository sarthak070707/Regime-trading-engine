'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent } from '@/components/ui/card';
import { TrendingUp, TrendingDown, BarChart3, IndianRupee, ShieldAlert, Scale, Wallet } from 'lucide-react';

export function DailySummary() {
  const { dailyStats, config, activeTrades } = useTradingStore();
  const dailyLossLimit = (config.capital * config.dailyLossLimit) / 100;
  const isLossLimitNear = Math.abs(dailyStats.dailyPnl) >= dailyLossLimit * 0.7;

  // Calculate profit factor
  const avgProfit = dailyStats.wins > 0
    ? dailyStats.totalPnl / dailyStats.wins
    : 0;
  const avgLoss = dailyStats.losses > 0
    ? Math.abs(dailyStats.dailyPnl - dailyStats.totalPnl) / dailyStats.losses
    : 0;
  const profitFactor = dailyStats.losses > 0
    ? (dailyStats.wins > 0 ? (avgProfit * dailyStats.wins) / (avgLoss * dailyStats.losses) : 0)
    : (dailyStats.wins > 0 ? Infinity : 0);

  // Capital utilization
  const usedCapital = activeTrades.reduce((sum, t) => sum + (t.entryPrice * t.quantity), 0);
  const capitalUtilPct = config.capital > 0 ? (usedCapital / config.capital) * 100 : 0;

  const stats = [
    {
      title: 'Daily P&L',
      value: `₹${dailyStats.dailyPnl.toLocaleString()}`,
      icon: IndianRupee,
      color: dailyStats.dailyPnl >= 0 ? 'text-emerald-600' : 'text-red-500',
      bgColor: dailyStats.dailyPnl >= 0 ? 'bg-emerald-50' : 'bg-red-50',
      subtext: isLossLimitNear ? '⚠ Near loss limit' : undefined,
      subtextColor: 'text-amber-600',
    },
    {
      title: 'Total P&L',
      value: `₹${dailyStats.totalPnl.toLocaleString()}`,
      icon: dailyStats.totalPnl >= 0 ? TrendingUp : TrendingDown,
      color: dailyStats.totalPnl >= 0 ? 'text-emerald-600' : 'text-red-500',
      bgColor: dailyStats.totalPnl >= 0 ? 'bg-emerald-50' : 'bg-red-50',
    },
    {
      title: 'Win Rate',
      value: `${dailyStats.winRate}%`,
      icon: BarChart3,
      color: dailyStats.winRate >= 50 ? 'text-emerald-600' : 'text-amber-600',
      bgColor: dailyStats.winRate >= 50 ? 'bg-emerald-50' : 'bg-amber-50',
      subtext: `${dailyStats.wins}W / ${dailyStats.losses}L`,
      subtextColor: 'text-muted-foreground',
    },
    {
      title: 'Max Drawdown',
      value: `₹${dailyStats.maxDrawdown.toLocaleString()}`,
      icon: ShieldAlert,
      color: dailyStats.maxDrawdown > 0 ? 'text-red-500' : 'text-muted-foreground',
      bgColor: dailyStats.maxDrawdown > 0 ? 'bg-red-50' : 'bg-muted/50',
    },
    {
      title: 'Profit Factor',
      value: profitFactor === Infinity ? '∞' : profitFactor.toFixed(2),
      icon: Scale,
      color: profitFactor >= 1.5 ? 'text-emerald-600' : profitFactor >= 1 ? 'text-amber-600' : 'text-red-500',
      bgColor: profitFactor >= 1.5 ? 'bg-emerald-50' : profitFactor >= 1 ? 'bg-amber-50' : 'bg-red-50',
    },
    {
      title: 'Capital Used',
      value: `${capitalUtilPct.toFixed(0)}%`,
      icon: Wallet,
      color: capitalUtilPct > 80 ? 'text-red-500' : capitalUtilPct > 50 ? 'text-amber-600' : 'text-emerald-600',
      bgColor: capitalUtilPct > 80 ? 'bg-red-50' : capitalUtilPct > 50 ? 'bg-amber-50' : 'bg-emerald-50',
      subtext: `₹${usedCapital.toLocaleString()} / ₹${config.capital.toLocaleString()}`,
      subtextColor: 'text-muted-foreground',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {stats.map((stat) => (
        <Card key={stat.title} className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] text-muted-foreground">{stat.title}</span>
              <div className={`p-1.5 rounded-md ${stat.bgColor}`}>
                <stat.icon className={`h-3.5 w-3.5 ${stat.color}`} />
              </div>
            </div>
            <p className={`text-lg font-bold ${stat.color}`}>{stat.value}</p>
            {stat.subtext && (
              <p className={`text-[11px] mt-0.5 ${stat.subtextColor}`}>{stat.subtext}</p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
