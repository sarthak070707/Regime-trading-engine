# Task 4 — Signal Engine Creation

## Agent: main

## Task
Create `/home/z/my-project/src/lib/bot/engine/signalEngine.ts` — the signal generation engine for the intraday trading bot.

## Work Log

### Files Read
- `/home/z/my-project/src/lib/bot/strategy.ts` — old strategy file with all condition checks and exit logic (515 lines)
- `/home/z/my-project/src/lib/bot/types.ts` — all type definitions (Candle, Indicators, Signal, SignalType, SignalStrength, ScanResult, ExitSignal, ExitReason, Trade, RegimeInfo)
- `/home/z/my-project/src/lib/bot/regimeFilter.ts` — existing regime filter with `isSessionTradable()` and `getMarketSession()` functions
- `/home/z/my-project/worklog.md` — prior task history

### Files Created
- `/home/z/my-project/src/lib/bot/engine/signalEngine.ts` (756 lines)

### Implementation Details

#### Exported Functions (5)
1. **`generateSignal()`** — Main signal generation pipeline:
   - Step 1: Check BUY conditions (6 conditions) in both 'signal' and 'trade' modes
   - Step 2: Check SELL conditions (6 conditions) in both 'signal' and 'trade' modes
   - Step 3: Determine intended direction (which side has more conditions, min 3/6)
   - Step 4: Consult RegimeInfo — if `canTrade === false` or regime is 'NEUTRAL', output NEUTRAL
   - Step 5: Calculate entry/SL/target levels using ATR-based method
   - Step 6: Calculate signal strength (STRONG/MODERATE/WEAK)

2. **`checkBuyConditions()`** — 6 BUY conditions with dual-mode thresholds:
   - Price > EMA9
   - EMA9 > EMA20
   - RSI > 48 (trade) / 45 (signal)
   - ADX > 20 (trade) / 12 (signal)
   - +DI > -DI
   - Volume spike

3. **`checkSellConditions()`** — 6 SELL conditions with dual-mode thresholds:
   - Price < EMA9
   - EMA9 < EMA20
   - RSI < 52 (trade) / 55 (signal)
   - ADX > 20 (trade) / 12 (signal)
   - -DI > +DI
   - Volume spike

4. **`checkExitConditions()`** — 13 exit condition checks with urgency levels:
   1. STOP_LOSS_HIT → IMMEDIATE
   2. TARGET_HIT → IMMEDIATE
   3. TRAILING_STOP → IMMEDIATE
   4. LUNCH_SESSION → WARNING (profit) / IMMEDIATE (loss)
   5. SIGNAL_REVERSAL → WARNING (4/6) / IMMEDIATE (5+/6)
   6. RSI_OVERBOUGHT → WARNING (RSI>75) / IMMEDIATE (RSI>80)
   7. RSI_OVERSOLD → WARNING (RSI<25) / IMMEDIATE (RSI<20)
   8. EMA_CROSSOVER → WARNING / IMMEDIATE (if price also wrong side)
   9. ADX_WEAKENING → WATCH / WARNING (ADX<12)
   10. VOLUME_DRYING → WATCH
   11. TAKE_PROFIT_HALF (1:1 R:R) → WATCH
   12. MARKET_CLOSE → WARNING (30min) / IMMEDIATE (15min)
   13. BREAKEVEN STOP suggestion → WATCH

5. **`isOppositeSignal()`** — Helper for detecting conflicting signals

#### Internal Functions (2)
- `calculateSignalStrength()` — STRONG (6/6 + RSI sweet spot) / MODERATE (5/6) / WEAK (3-4/6)
- `calculateLevels()` — ATR-based SL (1.5x ATR or prev candle low/high) + target (risk × targetRatio)

#### Key Design Decisions
- Signal Engine generates signals, does NOT decide to trade
- Regime Engine decides IF we can trade; Signal Engine decides WHICH direction
- If regime blocks: always output NEUTRAL with explanation
- No forced BUY/SELL when market is unclear
- Dual-mode thresholds: 'signal' (wider, for visibility) vs 'trade' (stricter, for execution)
- Minimum 3 CORE conditions (non-volume) required for trade execution
- Imports `isSessionTradable` and `getMarketSession` from `./regimeEngine` (to be created)

### Dependencies
- Types imported from `../types`
- Session functions imported from `./regimeEngine` (regimeEngine.ts not yet created — will need to re-export from `../regimeFilter`)

## Status: COMPLETE
