# Stock dashboard: development plan

Read-only. It shows market data and never places orders.

## Steps
1. Read Alpaca's official docs: stock snapshots, historical bars, assets, market clock, free-plan limits.
2. Backend (Flask): a small Alpaca client that only sends GET requests, keys from environment variables, short caching, clear errors.
3. Our own JSON routes: quotes, history, symbol search, market status.
4. Frontend: search, price and daily change, interactive chart with time ranges, statistics, watchlist saved in the browser, automatic refresh.
5. Missing data and API errors: show a plain message, never a made-up number.
6. Tests with fake Alpaca replies, then a check against the real service and a screen-size check in a browser.

## Safety
- Keys live in `.env` (ignored by Git) and are never sent to the browser.
- There is no order, trading or account-changing code.
