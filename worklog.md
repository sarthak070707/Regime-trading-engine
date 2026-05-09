---
Task ID: 1
Agent: main
Task: Implement EXIT signals for intraday trading bot

Work Log:
- Read all existing files: engine.ts, strategy.ts, types.ts, market-data.ts, risk-manager.ts, trading-store.ts, all UI components
- Added ExitSignal type and ExitReason union type to types.ts
- Added checkExitConditions() function to strategy.ts with 9 exit condition checks
- Updated engine.ts: integrated exit signals, auto-close IMMEDIATE trades, added clearCandleCache
- Upgraded global key from V2 to V3 with automatic V2 cleanup
- Fixed watchlist update to clear stale state for re-added stocks
- Updated trading-store.ts with ExitSignal types and recentExitSignals field
- Updated ActiveTrades: ExitAlertBanner, risk multiple badge, EXIT TRIGGERS guide
- Updated LiveSignals: ExitSignalCard, combined entry+exit signals, urgency badges
- Updated MarketScanner: EXIT NOW/CONSIDER EXIT/MONITOR badges, exit descriptions
- Updated TradeHistory: exit reason badges, trade duration, color-coded borders

Stage Summary:
- Complete EXIT signal system with 3 urgency levels (IMMEDIATE/WARNING/WATCH)
- Auto-exit for IMMEDIATE urgency trades
- Visual exit recommendations for WARNING and WATCH urgency
- Fixed dynamic stock initialization with cache clearing
- All TypeScript and lint checks pass

---
Task ID: 2
Agent: main
Task: Answer user questions about the bot and fix exit system weaknesses

Work Log:
- Read all key files: engine.ts, strategy.ts, risk-manager.ts, market-data.ts, trading-store.ts, active-trades.tsx, market-scanner.tsx, page.tsx
- Fixed stale exit signals in getBotState() — now only returns exit signals for stocks with active trades (matching tradeId)
- Fixed recentExitSignals cleanup in closeTrade() — removes exit signals for the specific trade being closed
- Improved trailing stop from 0.5% to 1% for more breathing room in risk-manager.ts
- Added time-based exit warning to strategy.ts checkExitConditions() — warns 30 min before square-off, IMMEDIATE 15 min before
- Added breakeven stop suggestion (exit condition #11) when in profit but SL not at breakeven yet
- Rewrote active-trades.tsx with comprehensive Exit Strategy Guide

Stage Summary:
- Exit system was already implemented but now much more visible and informative
- Fixed data hygiene: no stale exit signals for closed trades
- Trailing stop widened from 0.5% to 1% (less whipsaw)
- Time-based exit warnings added (30min and 15min before square-off)
- Exit Strategy Guide always visible on active trades
- All lint checks pass, dev server running fine
