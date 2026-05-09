---
Task ID: 1
Agent: Main Agent
Task: Fix Start button and implement live NSE stock data fetching

Work Log:
- Investigated the Start button issue: button was `disabled={!isConnected}` and `isConnected` defaulted to `false`
- Fixed `isConnected` to default to `true` in trading-store.ts since engine is in-process
- Removed `disabled={!isConnected}` from both the Switch and Button in bot-controls.tsx
- Added "Live Market" badge and "Start Bot"/"Stop Bot" labels to controls
- Rewrote market-data.ts to use Yahoo Finance v8 API for live NSE stock data
  - Added NSE_SYMBOLS mapping (23 stocks with Yahoo Finance .NS tickers and names)
  - Implemented fetchLiveQuote() and fetchHistoricalCandles() with caching and rate limiting
  - Added fetchLiveQuotes() for batch fetching
  - Kept fallback simulated data for when API is unavailable
- Rewrote engine.ts to use live data
  - Used globalThis for state persistence (survives Next.js HMR)
  - initializeStocks() fetches 5 days of 5m candles from Yahoo Finance
  - runPriceTick() refreshes live quotes every 5 seconds
  - runScanCycle() fetches fresh candles and runs strategy every 20 seconds
  - Graceful fallback to simulated data if API fails
- Updated trading-store.ts with liveDataEnabled flag and new default watchlist
- Updated types.ts with liveDataEnabled in BotStateResponse
- Updated config-panel.tsx with categorized NSE symbols (Blue Chip, Mid Cap, High Beta)
- Updated market-scanner.tsx with stock names, live data indicators, and volume display
- Updated page.tsx with "NSE Live Market Trading System" branding and live data badges

Stage Summary:
- Bot now fetches real-time NSE stock data from Yahoo Finance API
- Live quotes refresh every 5 seconds, candles every 20 seconds
- Successfully tested: loaded 375 live candles per stock, generated BUY signal for RELIANCE, opened trade
- Start button now always enabled (no connection dependency)
- State persists across Next.js HMR via globalThis pattern
- 23 NSE stocks available in watchlist with proper symbol mapping
