'use client';

import { useTradingStore } from '@/lib/trading-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Terminal, AlertTriangle, Info, Zap, CircleDot, ShieldAlert } from 'lucide-react';
import type { BotLogEntry } from '@/lib/trading-store';

const levelConfig: Record<string, { icon: typeof Info; color: string; bg: string }> = {
  INFO: { icon: Info, color: 'text-muted-foreground', bg: 'bg-muted/50' },
  WARN: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50' },
  ERROR: { icon: AlertTriangle, color: 'text-red-500', bg: 'bg-red-50' },
  SIGNAL: { icon: Zap, color: 'text-emerald-600', bg: 'bg-emerald-50' },
  TRADE: { icon: CircleDot, color: 'text-violet-600', bg: 'bg-violet-50' },
  REJECTION: { icon: ShieldAlert, color: 'text-orange-600', bg: 'bg-orange-50' },
};

function LogEntry({ log }: { log: BotLogEntry }) {
  const cfg = levelConfig[log.level] || levelConfig.INFO;
  const Icon = cfg.icon;
  const time = new Date(log.timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="flex items-start gap-2 py-1.5 px-2 rounded hover:bg-accent/30 text-xs">
      <Icon className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${cfg.color}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${cfg.color} ${cfg.bg}`}>
            {log.level}
          </Badge>
          <span className="text-muted-foreground">{time}</span>
        </div>
        <p className="mt-0.5 break-all">{log.message}</p>
      </div>
    </div>
  );
}

export function ActivityLog() {
  const { logs } = useTradingStore();

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Terminal className="h-4 w-4" />
          Activity Log
          <Badge variant="outline" className="text-xs ml-auto">
            {logs.length} entries
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-1">
        <ScrollArea className="h-[250px]">
          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
              <Terminal className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No activity yet</p>
              <p className="text-xs">Logs will appear here when the bot is active</p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {logs.map((log) => (
                <LogEntry key={log.id} log={log} />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
