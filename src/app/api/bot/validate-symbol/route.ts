import { NextResponse } from 'next/server';
import { fetchLiveQuote, NSE_SYMBOLS, getSymbolName } from '@/lib/bot/market-data';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get('symbol')?.trim().toUpperCase();

    if (!symbol) {
      return NextResponse.json({ valid: false, error: 'No symbol provided' }, { status: 400 });
    }

    // Check if it's a known symbol first
    if (NSE_SYMBOLS[symbol]) {
      return NextResponse.json({
        valid: true,
        name: NSE_SYMBOLS[symbol].name,
        known: true,
      });
    }

    // Try to fetch from Yahoo Finance with .NS suffix
    // We need to add it temporarily to try the fetch
    const yahooSymbol = `${symbol}.NS`;

    try {
      const YF_BASE = 'https://query2.finance.yahoo.com';
      const url = `${YF_BASE}/v8/finance/chart/${yahooSymbol}?interval=5m&range=1d`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        return NextResponse.json({ valid: false, symbol, yahooSymbol });
      }

      const data = await res.json();
      const result = data?.chart?.result?.[0];
      if (!result) {
        return NextResponse.json({ valid: false, symbol, yahooSymbol });
      }

      const meta = result.meta;
      const price = meta?.regularMarketPrice ?? 0;
      const previousClose = meta?.previousClose ?? 0;

      if (price === 0 && previousClose === 0) {
        return NextResponse.json({ valid: false, symbol, yahooSymbol });
      }

      // Valid symbol found! Register it in the backend symbol map
      // This allows the engine to use it going forward
      const name = meta?.shortName || meta?.longName || symbol;

      // Dynamically register this symbol
      NSE_SYMBOLS[symbol] = {
        yahoo: yahooSymbol,
        name: name,
        basePrice: price,
        sector: 'Custom',
      };

      return NextResponse.json({
        valid: true,
        name,
        price,
        symbol,
        yahooSymbol,
        known: false,
      });
    } catch (error) {
      return NextResponse.json({ valid: false, symbol, yahooSymbol, error: String(error) });
    }
  } catch (error) {
    return NextResponse.json({ valid: false, error: String(error) }, { status: 500 });
  }
}
