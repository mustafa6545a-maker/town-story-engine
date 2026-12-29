# Market Dashboard

A read-only stock dashboard made with Python, Flask and Alpaca market data. It cannot place orders.

## Start it

1. Install the parts: `python -m pip install -r requirements.txt`
2. Copy `.env.example` to `.env` and put your **paper** API keys in it. Never share that file.
3. Run `python app.py`
4. Open http://127.0.0.1:5000

## What the numbers mean

- **Latest price:** live, but from the IEX exchange only (Alpaca's free plan).
- **Daily change:** latest price compared with the previous day's full-market close.
- **Charts, volume, statistics:** full market, at least 15 minutes old.
- A dash (—) means the data is not available.
- The page updates every 15 seconds while the market is open, every 60 seconds when closed.
- The watchlist is saved in your browser.

## Test it

`python -m pip install pytest` then `python -m pytest tests`

Made to run on your own computer. Do not put it on the public internet without adding a login.

Charts: TradingView Lightweight Charts (see `static/vendor/lightweight-charts.LICENSE`).
