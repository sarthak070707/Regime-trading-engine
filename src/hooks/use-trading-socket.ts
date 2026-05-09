'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useTradingStore } from '@/lib/trading-store';

export function useTradingSocket() {
  const socketRef = useRef<Socket | null>(null);
  const { setBotState, setConnected, setQuotes, addSignal, addTrade, updateTrade, addLog } = useTradingStore();

  useEffect(() => {
    // Connect to trading bot service through Caddy gateway
    // The XTransformPort query parameter tells Caddy to forward to port 3002
    const socket = io({
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      query: {
        XTransformPort: '3002',
      },
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 2000,
      timeout: 15000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to trading bot');
      setConnected(true);
    });

    socket.on('disconnect', (reason) => {
      console.log('Disconnected from trading bot:', reason);
      setConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('Connection error:', error.message);
      setConnected(false);
    });

    // Initial state
    socket.on('bot:state', (state) => {
      setBotState(state);
    });

    // Real-time quotes
    socket.on('market:quotes', (quotes) => {
      setQuotes(quotes);
    });

    // New signal
    socket.on('signal:new', (signal) => {
      addSignal(signal);
    });

    // Trade opened
    socket.on('trade:opened', (trade) => {
      addTrade(trade);
    });

    // Trade closed
    socket.on('trade:closed', (trade) => {
      updateTrade(trade);
    });

    // Bot status
    socket.on('bot:started', () => {
      setBotState({ isRunning: true });
    });

    socket.on('bot:stopped', () => {
      setBotState({ isRunning: false });
    });

    // Logs
    socket.on('bot:log', (log) => {
      addLog(log);
    });

    socket.on('bot:daily-limit-reached', (stats) => {
      setBotState({ dailyStats: stats });
    });

    return () => {
      socket.disconnect();
    };
  }, [setBotState, setConnected, setQuotes, addSignal, addTrade, updateTrade, addLog]);

  const startBot = () => {
    socketRef.current?.emit('bot:start');
  };

  const stopBot = () => {
    socketRef.current?.emit('bot:stop');
  };

  const updateConfig = (config: Partial<import('@/lib/trading-store').BotConfig>) => {
    socketRef.current?.emit('config:update', config);
  };

  const closeTrade = (tradeId: string) => {
    socketRef.current?.emit('trade:close', tradeId);
  };

  const updateWatchlist = (watchlist: string[]) => {
    socketRef.current?.emit('watchlist:update', watchlist);
  };

  const getSymbols = () => {
    socketRef.current?.emit('symbols:get');
  };

  return { startBot, stopBot, updateConfig, closeTrade, updateWatchlist, getSymbols, socket: socketRef };
}
