import { NextResponse } from 'next/server';
import { closeTradeById, getBotState } from '@/lib/bot/engine';

export async function POST(request: Request) {
  try {
    const { tradeId } = await request.json();
    closeTradeById(tradeId);
    const state = getBotState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to close trade' }, { status: 500 });
  }
}
