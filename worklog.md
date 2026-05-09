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
