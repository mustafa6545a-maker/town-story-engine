"""Flask stock dashboard (read-only). Run:  python app.py"""
import os
import re
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request

import market
from alpaca import AlpacaClient, AlpacaError

SYMBOL = re.compile(r"^[A-Z]{1,6}([.\-][A-Z]{1,2})?$")
MAX_SYMBOLS = 30
# Exchange-traded funds that follow the big US indexes.
OVERVIEW = [("SPY", "S&P 500"), ("QQQ", "Nasdaq 100"), ("DIA", "Dow Jones"), ("IWM", "Small caps")]
STATS_DAYS = 420


def clean_symbol(text):
    symbol = (text or "").strip().upper()
    if not SYMBOL.match(symbol):
        raise AlpacaError("That is not a valid ticker symbol.", 400)
    return symbol


def create_app(client=None):
    load_dotenv(Path(__file__).with_name(".env"))
    client = client or AlpacaClient(os.environ.get("ALPACA_API_KEY"), os.environ.get("ALPACA_SECRET_KEY"))
    app = Flask(__name__)

    @app.after_request
    def security_headers(response):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:")
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.errorhandler(AlpacaError)
    def alpaca_problem(error):
        return jsonify(error=str(error)), error.status

    @app.get("/")
    def home():
        return render_template("index.html")

    @app.get("/api/quotes")
    def quotes():
        asked = [s for s in request.args.get("symbols", "").split(",") if s]
        symbols = list(dict.fromkeys(clean_symbol(s) for s in asked))
        if not symbols or len(symbols) > MAX_SYMBOLS:
            raise AlpacaError(f"Ask for 1 to {MAX_SYMBOLS} symbols.", 400)
        snapshots = client.snapshots(symbols)
        daily = client.bars(symbols, "1Day", *market.window(12), ttl=120)
        return jsonify(quotes=[market.quote(s, snapshots.get(s), daily.get(s, [])) for s in symbols])

    @app.get("/api/overview")
    def overview():
        symbols = [s for s, _ in OVERVIEW]
        snapshots = client.snapshots(symbols)
        daily = client.bars(symbols, "1Day", *market.window(12), ttl=120)
        return jsonify(quotes=[{**market.quote(s, snapshots.get(s), daily.get(s, [])), "label": label}
                               for s, label in OVERVIEW])

    @app.get("/api/stock/<symbol>")
    def stock(symbol):
        symbol = clean_symbol(symbol)
        snapshot = client.snapshots([symbol]).get(symbol)
        daily = client.bars([symbol], "1Day", *market.window(STATS_DAYS), ttl=120).get(symbol, [])
        if not snapshot and not daily:
            raise AlpacaError(f"No market data found for {symbol}.", 404)
        try:  # the company name is nice to have; prices still work without it
            asset = next((a for a in client.assets() if a["symbol"] == symbol), {})
        except AlpacaError:
            asset = {}
        return jsonify(quote=market.quote(symbol, snapshot, daily),
                       stats=market.statistics_for(daily),
                       name=asset.get("name"), exchange=asset.get("exchange"))

    @app.get("/api/history/<symbol>")
    def history(symbol):
        symbol = clean_symbol(symbol)
        range_name = request.args.get("range", "1M")
        if range_name not in market.RANGES:
            raise AlpacaError("Unknown chart range.", 400)
        timeframe, days, _ = market.RANGES[range_name]
        bars = client.bars([symbol], timeframe, *market.window(days)).get(symbol, [])
        return jsonify(symbol=symbol, range=range_name, points=market.chart_points(bars, range_name))

    @app.get("/api/search")
    def search():
        text = request.args.get("q", "").strip().upper()[:40]
        if not text:
            return jsonify(results=[])
        matches = []
        for asset in client.assets():
            symbol, name = asset.get("symbol", ""), asset.get("name") or ""
            if asset.get("exchange") == "OTC" or not SYMBOL.match(symbol):
                continue
            if symbol == text:
                rank = 0
            elif symbol.startswith(text):
                rank = 1
            elif name.upper().startswith(text):
                rank = 2
            elif len(text) > 2 and text in name.upper():
                rank = 3
            else:
                continue
            matches.append((rank, len(symbol), symbol, name))
        return jsonify(results=[{"symbol": s, "name": n} for _, _, s, n in sorted(matches)[:8]])

    @app.get("/api/clock")
    def clock():
        data = client.clock()
        return jsonify({k: data.get(k) for k in ("is_open", "next_open", "next_close", "timestamp")})

    return app


if __name__ == "__main__":
    # 127.0.0.1 means only this computer can open the dashboard.
    create_app().run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)))
