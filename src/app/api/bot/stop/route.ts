import { NextResponse } from 'next/server';
import { stopBot, getBotState } from '@/lib/bot/engine';

export async function POST() {
  try {
    stopBot();
    const state = getBotState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to stop bot' }, { status: 500 });
  }
}
