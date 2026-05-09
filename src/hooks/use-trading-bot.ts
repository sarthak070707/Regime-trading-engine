'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTradingStore } from '@/lib/trading-store';

const POLL_INTERVAL = 2000; // Poll every 2 seconds

export function useTradingBot() {
  const { setBotState, setConnected } = useTradingStore();
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch bot state
  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/bot/state');
      if (res.ok) {
        const data = await res.json();
        setBotState(data);
        setConnected(true);
      } else {
        setConnected(false);
      }
    } catch {
      setConnected(false);
    }
  }, [setBotState, setConnected]);

  // Start polling
  useEffect(() => {
    fetchState(); // Initial fetch
    pollRef.current = setInterval(fetchState, POLL_INTERVAL);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fetchState]);

  const startBot = async () => {
    try {
      const res = await fetch('/api/bot/start', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setBotState(data);
      }
    } catch (error) {
      console.error('Failed to start bot:', error);
    }
  };

  const stopBot = async () => {
    try {
      const res = await fetch('/api/bot/stop', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setBotState(data);
      }
    } catch (error) {
      console.error('Failed to stop bot:', error);
    }
  };

  const updateConfig = async (newConfig: Partial<import('@/lib/trading-store').BotConfig>) => {
    try {
      const res = await fetch('/api/bot/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig),
      });
      if (res.ok) {
        const data = await res.json();
        setBotState(data);
      }
    } catch (error) {
      console.error('Failed to update config:', error);
    }
  };

  const closeTrade = async (tradeId: string) => {
    try {
      const res = await fetch('/api/bot/trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tradeId }),
      });
      if (res.ok) {
        const data = await res.json();
        setBotState(data);
      }
    } catch (error) {
      console.error('Failed to close trade:', error);
    }
  };

  const updateWatchlist = async (watchlist: string[]) => {
    await updateConfig({ watchlist });
  };

  const resetBot = async () => {
    try {
      const res = await fetch('/api/bot/reset', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setBotState(data);
      }
    } catch (error) {
      console.error('Failed to reset bot:', error);
    }
  };

  return { startBot, stopBot, updateConfig, closeTrade, updateWatchlist, resetBot };
}
