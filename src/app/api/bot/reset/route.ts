import { NextResponse } from 'next/server';
import { resetEngine, getBotState, startBot } from '@/lib/bot/engine';

export async function POST() {
  try {
    resetEngine();
    // Auto-start after reset for convenience
    startBot();
    const state = getBotState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to reset engine' }, { status: 500 });
  }
}
