'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Target } from 'lucide-react';

export function PerformanceMetrics() {
  const { dailyStats, closedTrades } = useTradingStore();

  const winLossData = [
    { name: 'Wins', value: dailyStats.wins, color: '#10b981' },
    { name: 'Losses', value: dailyStats.losses, color: '#ef4444' },
  ];

  // Calculate P&L distribution for last 10 trades
  const recentPnL = closedTrades.slice(0, 10).map((trade, i) => ({
    trade: `#${i + 1}`,
    pnl: trade.pnl || 0,
  })).reverse();

  const avgProfit = dailyStats.wins > 0 
    ? closedTrades.filter(t => (t.pnl || 0) > 0).reduce((s, t) => s + (t.pnl || 0), 0) / dailyStats.wins 
    : 0;
  const avgLoss = dailyStats.losses > 0 
    ? closedTrades.filter(t => (t.pnl || 0) < 0).reduce((s, t) => s + Math.abs(t.pnl || 0), 0) / dailyStats.losses 
    : 0;
  const profitFactor = avgLoss > 0 ? avgProfit / avgLoss : avgProfit > 0 ? Infinity : 0;

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Target className="h-4 w-4" />
          Performance Metrics
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Win/Loss Pie Chart */}
        <div className="flex items-center gap-4">
          <div className="w-24 h-24">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={winLossData}
                  cx="50%"
                  cy="50%"
                  innerRadius={20}
                  outerRadius={40}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {winLossData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>Wins: {dailyStats.wins}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <span>Losses: {dailyStats.losses}</span>
            </div>
            <div className="pt-1">
              <span className="text-muted-foreground">Win Rate: </span>
              <span className="font-medium">{dailyStats.winRate}%</span>
            </div>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2 rounded-md bg-muted/50">
            <p className="text-muted-foreground">Avg Profit</p>
            <p className="font-medium text-emerald-600">₹{avgProfit.toFixed(2)}</p>
          </div>
          <div className="p-2 rounded-md bg-muted/50">
            <p className="text-muted-foreground">Avg Loss</p>
            <p className="font-medium text-red-500">₹{avgLoss.toFixed(2)}</p>
          </div>
          <div className="p-2 rounded-md bg-muted/50">
            <p className="text-muted-foreground">Profit Factor</p>
            <p className="font-medium">{profitFactor === Infinity ? '∞' : profitFactor.toFixed(2)}</p>
          </div>
          <div className="p-2 rounded-md bg-muted/50">
            <p className="text-muted-foreground">Max Drawdown</p>
            <p className="font-medium text-red-500">₹{dailyStats.maxDrawdown.toFixed(2)}</p>
          </div>
        </div>

        {/* P&L Bar Chart */}
        {recentPnL.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-2">Recent Trade P&L</p>
            <div className="h-28">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentPnL} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="trade" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip 
                    formatter={(value: number) => [`₹${value.toFixed(2)}`, 'P&L']}
                    contentStyle={{ fontSize: 12 }}
                  />
                  <Bar dataKey="pnl" radius={[2, 2, 0, 0]}>
                    {recentPnL.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.pnl >= 0 ? '#10b981' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
