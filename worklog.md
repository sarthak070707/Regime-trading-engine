---
Task ID: 2
Agent: Main Agent
Task: Fix live stock data fetching, signal generation, and dashboard integration

Work Log:
- Analyzed the full codebase: engine.ts, market-data.ts, strategy.ts, indicators.ts, risk-manager.ts, trading-store.ts, and all UI components
- Verified Yahoo Finance API is accessible from sandbox (curl test returned 200 with live RELIANCE.NS data at ₹1435.20)
- Fixed engine.ts getBotState() to include missing fields: lastScanTime, scanCycleSeconds, scanResults (was lastScanResults)
- Enriched stockQuotes response with recentCloses, signalType, signalStrength from recent signals
- Enriched signals with conditionsPassed and conditionsFailed from strategy results
- Added lastScanTime tracking to engine state (updated after each scan cycle)
- Fixed risk-manager.ts isSquareOffTime() to use IST time instead of server local time
- Updated trading-store.ts BotState interface with lastScanTime and scanCycleSeconds fields
- Added conditionsPassed/conditionsFailed to Signal type in both types.ts and trading-store.ts
- Updated strategy.ts to include conditions in signal objects at creation time (not just in ScanResult)
- Added resetEngine() function to engine.ts for clearing stale globalThis state
- Created /api/bot/reset route for resetting and restarting the bot
- Added resetBot to use-trading-bot hook
- Updated bot-controls.tsx with loading state, better Start button UX
- Updated page.tsx with connection indicator, data source badge, and improved header

Stage Summary:
- Bot fetches live NSE stock data from Yahoo Finance API (10 stocks by default)
- Signals now include conditionsPassed/conditionsFailed for frontend display
- Stock quotes include recentCloses for sparkline charts
- RELIANCE generated STRONG BUY signal with all 6 conditions passed
- Live data: RELIANCE ₹1435.20, SBIN ₹1019.30, TATASTEEL ₹214.49, etc.
- Square-off time now correctly uses IST timezone
- Engine reset endpoint allows clearing stale state between code changes
- Lint passes with zero errors
