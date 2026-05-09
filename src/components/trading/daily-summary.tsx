'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, BarChart3, IndianRupee } from 'lucide-react';

export function DailySummary() {
  const { dailyStats, config } = useTradingStore();
  const dailyLossLimit = (config.capital * config.dailyLossLimit) / 100;
  const isLossLimitNear = Math.abs(dailyStats.dailyPnl) >= dailyLossLimit * 0.7;

  const stats = [
    {
      title: 'Daily P&L',
      value: `₹${dailyStats.dailyPnl.toLocaleString()}`,
      icon: IndianRupee,
      color: dailyStats.dailyPnl >= 0 ? 'text-emerald-600' : 'text-red-500',
      bgColor: dailyStats.dailyPnl >= 0 ? 'bg-emerald-50' : 'bg-red-50',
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
    },
    {
      title: 'Trades',
      value: `${dailyStats.wins}W / ${dailyStats.losses}L`,
      icon: BarChart3,
      color: 'text-foreground',
      bgColor: 'bg-muted/50',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {stats.map((stat) => (
        <Card key={stat.title} className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">{stat.title}</span>
              <div className={`p-1.5 rounded-md ${stat.bgColor}`}>
                <stat.icon className={`h-3.5 w-3.5 ${stat.color}`} />
              </div>
            </div>
            <p className={`text-lg font-bold ${stat.color}`}>{stat.value}</p>
            {stat.title === 'Daily P&L' && isLossLimitNear && (
              <p className="text-xs text-amber-600 mt-1">⚠ Near daily loss limit</p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
