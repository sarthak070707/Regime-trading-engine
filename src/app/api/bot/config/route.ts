import { NextResponse } from 'next/server';
import { updateBotConfig, getBotState } from '@/lib/bot/engine';

export async function POST(request: Request) {
  try {
    const newConfig = await request.json();
    updateBotConfig(newConfig);
    const state = getBotState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update config' }, { status: 500 });
  }
}
