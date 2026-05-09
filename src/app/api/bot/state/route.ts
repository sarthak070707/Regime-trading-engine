import { NextResponse } from 'next/server';
import { getBotState, resetEngine } from '@/lib/bot/engine';

export async function GET() {
  try {
    const state = getBotState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to get bot state' }, { status: 500 });
  }
}
