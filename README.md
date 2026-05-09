<p align="center">
  <img src="./public/banner.png" alt="IntradayBot Banner" width="100%" />
</p>

<h1 align="center">IntradayBot</h1>

<p align="center">
  <strong>Algorithmic Intraday Trading System for NSE (India)</strong><br/>
  Regime-Filtered Signal Engine with Live Market Data, Risk Management & Real-Time Dashboard
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5-blue?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss" alt="Tailwind" />
  <img src="https://img.shields.io/badge/shadcn%2Fui-New_York-black" alt="shadcn/ui" />
  <img src="https://img.shields.io/badge/Yahoo_Finance-Live_Data-6001D2?logo=yahoo" alt="Yahoo Finance" />
  <img src="https://img.shields.io/badge/Bun-Runtime-f9f1e0?logo=bun" alt="Bun" />
</p>

---

## Overview

IntradayBot is a **fully self-contained intraday trading system** for the National Stock Exchange of India (NSE). It combines a 6-state **Regime Engine** that classifies market quality in real-time, a **Signal Engine** that generates entry/exit signals with 6 technical conditions, and a **Risk Engine** that manages position sizing, stop-losses, and daily limits — all presented through a real-time Next.js dashboard.

> **Note:** This is a signal generation & tracking system. It does **not** execute real orders on any exchange.

---

## Key Features

### Regime Engine (6 Market Quality States)

The Regime Engine is the **authoritative gatekeeper** — if the regime doesn't pass, no trade is generated. Period.

| State | Meaning | Tradeable? | Trigger |
|---|---|---|---|
| **TRENDING** | All filters pass, clear directional move | ✅ | Quality score ≥ 70 |
| **CHOPPY** | ADX too low, sideways/indecision | ❌ | ADX < 20 or weak candles |
| **LOW_VOLATILITY** | ATR too low, dead stock | ❌ | ATR/Price < 0.3% |
| **OPENING_VOLATILITY** | Before 9:30 IST, chaotic open | ❌ | Session is OPENING_RANGE |
| **LUNCH_SESSION** | 12:00–13:30 IST, momentum dies | ❌ | Session is LUNCH |
| **OVEREXTENDED** | Price too far from VWAP, chasing | ❌ | Price > ±1.5% from VWAP |

### 5 Hard Regime Filters

1. **TIME_SESSION** — Blocks off-hours, opening range, and lunch sessions
2. **ADX_TREND** — ADX must be ≥ 20 (rejects sideways markets)
3. **ATR_EXPANSION** — ATR/Price must be ≥ 0.3% (rejects dead stocks)
4. **CANDLE_BODY** — At least 2 of last 3 candles must have body ≥ 40% of range
5. **VWAP_DISTANCE** — Price must be within ±1.5% of VWAP (rejects chasing)

Plus an **Opening Range Breakout (ORB)** check: trades inside the 9:15–9:30 IST range are blocked.

### Signal Engine (6 Conditions)

**BUY Conditions:**
1. Price > EMA9
2. EMA9 > EMA20 (bullish alignment)
3. RSI > 48 (trade) / 45 (signal display)
4. ADX > 20 (trade) / 12 (signal display)
5. +DI > −DI (bullish directional)
6. Volume spike (> 1.1× average)

**SELL Conditions:** Mirror of BUY.

| Strength | Condition |
|---|---|
| **STRONG** | 6/6 + RSI in sweet spot |
| **MODERATE** | 5/6 conditions |
| **WEAK** | 3–4/6 conditions |

Trade execution requires **4/6 conditions + 3 core conditions** + regime must be `TRENDING`.

### Risk Management

| Rule | Value |
|---|---|
| Risk per trade | 1% of capital |
| Daily loss limit | 3% of capital (hard block) |
| Max open trades | 5 |
| Trade cooldown | 5 min per stock |
| Square-off time | 15:15 IST (auto-close all) |
| Trailing stop | 1% trail, only moves favorably |
| One trade per stock | No duplicate positions |

### 13 Exit Conditions (3 Urgency Levels)

| Urgency | Auto-Action | Examples |
|---|---|---|
| 🚨 **IMMEDIATE** | Auto-closed | Stop loss, Target hit, Trailing stop, Extreme RSI |
| ⚠️ **WARNING** | Alert only | RSI overbought, EMA crossover, Market close approaching |
| 👁️ **WATCH** | Monitor | ADX weakening, Volume drying, Breakeven stop |

---

## Architecture

```
Market Data → Indicators → Regime Engine → Signal Engine → Execution Engine
(Yahoo API)   (EMA/RSI/    (5 filters +      (6 conditions)   (8 checks +
               ADX/ATR/     ORB + score)                       rejection log)
               VWAP/Vol)
```

```
src/
├── app/
│   ├── page.tsx                    # Main dashboard (single-page app)
│   ├── layout.tsx                  # Root layout
│   └── api/bot/
│       ├── start/route.ts          # POST - Start bot engine
│       ├── stop/route.ts           # POST - Stop bot (closes all)
│       ├── state/route.ts          # GET  - Full bot state (polling)
│       ├── config/route.ts         # POST - Update configuration
│       ├── trade/route.ts          # POST - Close specific trade
│       ├── reset/route.ts          # POST - Reset engine
│       └── validate-symbol/route.ts # GET  - Validate NSE symbol
├── components/
│   ├── trading/
│   │   ├── bot-controls.tsx        # Start/Stop/Status controls
│   │   ├── config-panel.tsx        # Capital, risk, watchlist config
│   │   ├── market-scanner.tsx      # Live scan with regime info
│   │   ├── live-signals.tsx        # BUY/SELL/NEUTRAL signal feed
│   │   ├── active-trades.tsx       # Open positions with P&L
│   │   ├── trade-rejections.tsx    # Why trades were blocked
│   │   ├── trade-history.tsx       # Closed trade history
│   │   ├── performance-metrics.tsx # Win rate, P&L charts
│   │   ├── daily-summary.tsx       # Daily stats cards
│   │   └── activity-log.tsx        # Real-time log feed
│   └── ui/                         # shadcn/ui components
├── hooks/
│   ├── use-trading-bot.ts          # Bot API polling hook
│   └── use-trading-socket.ts       # WebSocket hook (optional)
├── lib/
│   ├── bot/
│   │   ├── engine.ts               # Main orchestrator
│   │   ├── engine/
│   │   │   ├── regimeEngine.ts     # Market quality assessment
│   │   │   ├── signalEngine.ts     # Signal generation
│   │   │   ├── riskEngine.ts       # Position sizing & risk
│   │   │   └── executionEngine.ts  # Trade execution & rejection log
│   │   ├── indicators/
│   │   │   ├── ema.ts              # EMA 9/20 + RSI 14
│   │   │   ├── adx.ts              # ADX 14 + DMI
│   │   │   ├── atr.ts              # ATR 14
│   │   │   └── vwap.ts             # VWAP + Volume spike
│   │   ├── market-data.ts          # Yahoo Finance API + caching
│   │   ├── strategy.ts             # Legacy strategy (reference)
│   │   └── types.ts                # All TypeScript types
│   ├── trading-store.ts            # Zustand global state
│   └── db.ts                       # Prisma client
└── prisma/
    └── schema.prisma               # Database schema (SQLite)
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 16 (App Router, React 19, Turbopack) |
| **Language** | TypeScript 5 (strict) |
| **Styling** | Tailwind CSS 4 + shadcn/ui (New York) |
| **State** | Zustand 5 (client), TanStack Query 5 (server) |
| **Database** | SQLite via Prisma 6 |
| **Charts** | Recharts 2.15 |
| **Market Data** | Yahoo Finance v8/v7 API (no API key needed) |
| **Runtime** | Bun |
| **Icons** | Lucide React |

---

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) (recommended) or Node.js 18+
- No API keys required — Yahoo Finance is used without authentication

### Installation

```bash
# Clone the repository
git clone https://github.com/your-username/intraday-bot.git
cd intraday-bot

# Install dependencies
bun install

# Set up the database
bun run db:push

# Start the development server
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Environment Variables

Create a `.env` file in the root directory:

```env
DATABASE_URL="file:./db/custom.db"
```

That's it — no API keys or external services required.

---

## Usage

1. **Configure** — Set your capital, risk %, watchlist, and square-off time in the Configuration panel
2. **Start** — Click the green "Start Bot" button to begin scanning
3. **Monitor** — Watch live signals, active trades, and regime state in real-time
4. **Review** — Check rejected trades (the "Rejections" tab shows exactly WHY trades were blocked)

### Watchlist

40+ NSE stocks are pre-mapped including:
- **Blue Chip:** RELIANCE, HDFCBANK, ICICIBANK, TCS, INFY, SBIN, AXISBANK, KOTAKBANK, BAJFINANCE
- **Mid Cap:** SUNPHARMA, HCLTECH, MARUTI, LT, HINDALCO
- **Energy & Power:** ONGC, NTPC, POWERGRID
- **Pharma & FMCG:** DRREDDY, CIPLA, ITC, HINDUNILVR, TITAN
- **Auto & Telecom:** TATAMOTORS, ASHOKLEY, BHARTIARTL
- **High Beta:** YESBANK, SUZLON, PNB, BANKBARODA

You can add **any NSE symbol** at runtime — it's automatically registered with the `.NS` suffix and validated against Yahoo Finance.

---

## Dashboard Preview

The dashboard features:

- **Header** — IST clock, market status badge, connection indicator, live quote ticker
- **Bot Controls** — Start/Stop with scan countdown timer and status badges
- **Daily Summary** — 6 metric cards (Daily P&L, Total P&L, Win Rate, Max Drawdown, Profit Factor, Capital Used)
- **Live Signals** — Real-time BUY/SELL signal feed with strength indicators and condition breakdowns
- **Active Trades** — Open positions with P&L, SL, target, trailing stop, and exit signals
- **Market Scanner** — Per-stock regime state, quality score, indicators, and signal direction
- **Configuration** — Capital, risk, timeframe, watchlist management with quick-add categories
- **Activity Log** — Color-coded real-time log (INFO/WARN/ERROR/SIGNAL/TRADE/REJECTION)
- **Trade Rejections** — Transparency panel showing exactly why each trade was blocked
- **Trade History** — Closed trade history with P&L breakdown
- **Performance Metrics** — Win/Loss pie chart, P&L bar chart, key metrics

---

## Market Data

| Feature | Detail |
|---|---|
| **Source** | Yahoo Finance API (v8 chart + v7 spark) |
| **Fallback** | Simulated data with realistic random-walk |
| **Quote refresh** | Every 8 seconds |
| **Scan cycle** | Every 15 seconds |
| **Candle caching** | 5s TTL for quotes, 30s for candles |
| **Rate limiting** | 1 API call/second with 3 retries + exponential backoff |

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/bot/state` | Full bot state (polled every 2s by frontend) |
| `POST` | `/api/bot/start` | Start the bot engine |
| `POST` | `/api/bot/stop` | Stop the bot (closes all positions) |
| `POST` | `/api/bot/config` | Update configuration (capital, risk, watchlist, etc.) |
| `POST` | `/api/bot/trade` | Close a specific trade by ID |
| `POST` | `/api/bot/reset` | Reset the entire engine |
| `GET` | `/api/bot/validate-symbol?symbol=X` | Validate an NSE symbol against Yahoo Finance |

---

## Key Design Decisions

1. **Regime is Authoritative** — If regime fails, strategy NEVER runs. It's a hard block, not "reduced confidence."
2. **Trade Rejection Logging** — Every rejected trade is logged with reason, regime state, and blocking filter. Full transparency.
3. **Auto-Close on IMMEDIATE Urgency** — Stop losses, trailing stops, and targets are auto-executed. No manual intervention needed.
4. **Opening Range Breakout (ORB)** — The 9:15–9:30 IST range is built automatically; only breakout trades are taken after 9:30.
5. **Lunch Session Kill Switch** — No new trades between 12:00–13:30 IST. Existing losing positions are auto-closed.
6. **Dual Threshold System** — Relaxed thresholds for signal display (3/6 conditions) so you can see what's forming, but stricter thresholds for trade execution (4/6 + 3 core conditions).
7. **Engine Persistence** — Uses `globalThis` to survive Next.js HMR hot reloads during development.

---

## Technical Indicators

| Indicator | Period | Purpose |
|---|---|---|
| **EMA** | 9 & 20 | Trend direction & crossover signals |
| **RSI** | 14 | Momentum / overbought-oversold |
| **ADX / DMI** | 14 | Trend strength & directional bias |
| **ATR** | 14 | Volatility & stop-loss calculation |
| **VWAP** | — | Intraday institutional benchmark |
| **Volume Spike** | 20-period avg | > 1.1× average volume detection |

Minimum 25 candles required for indicator calculation.

---

## Scripts

| Script | Command |
|---|---|
| `bun run dev` | Start development server on port 3000 |
| `bun run build` | Production build with standalone output |
| `bun run start` | Start production server |
| `bun run lint` | Run ESLint |
| `bun run db:push` | Push Prisma schema to database |
| `bun run db:generate` | Generate Prisma client |
| `bun run db:migrate` | Run database migrations |
| `bun run db:reset` | Reset database |

---

## Disclaimer

This project is for **educational and research purposes only**. It does not constitute financial advice and should not be used for actual trading without proper risk assessment. The signals generated by this system are based on technical indicators and are not guaranteed to be profitable. Always do your own research and consult with a qualified financial advisor before making any investment decisions.

---

## License

MIT
