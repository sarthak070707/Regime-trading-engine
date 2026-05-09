import { NextResponse } from 'next/server';
import { startBot, getBotState } from '@/lib/bot/engine';

export async function POST() {
  try {
    startBot();
    const state = getBotState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to start bot' }, { status: 500 });
  }
}
