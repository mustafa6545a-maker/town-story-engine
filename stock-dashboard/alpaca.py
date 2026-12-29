"""A small read-only Alpaca client. It can only send GET requests to the paths below."""
import threading
import time

import requests

DATA = "https://data.alpaca.markets"
# Only used for the market clock and the list of stocks. No orders, no account.
REFERENCE = "https://paper-api.alpaca.markets"
ALLOWED = {
    (DATA, "/v2/stocks/snapshots"),
    (DATA, "/v2/stocks/bars"),
    (REFERENCE, "/v2/clock"),
    (REFERENCE, "/v2/assets"),
}


class AlpacaError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.status = status


class AlpacaClient:
    def __init__(self, key, secret, session=None):
        self.ready = bool(key and secret)
        self.session = session or requests.Session()
        self.headers = {"APCA-API-KEY-ID": key or "", "APCA-API-SECRET-KEY": secret or ""}
        self.cache = {}
        self.lock = threading.Lock()

    def get(self, base, path, params=None, ttl=10):
        """GET with a short cache, so many open tabs don't hit the rate limit."""
        if (base, path) not in ALLOWED:
            raise ValueError("Not a read-only market data path")
        if not self.ready:
            raise AlpacaError("Alpaca keys are missing. Add them to the .env file and restart.", 503)
        key = (path, tuple(sorted((params or {}).items())))
        with self.lock:
            hit = self.cache.get(key)
            if hit and hit[0] > time.monotonic():
                return hit[1]
        try:
            reply = self.session.get(base + path, params=params, headers=self.headers, timeout=20)
        except requests.RequestException:
            raise AlpacaError("Could not reach Alpaca. Check your internet connection.")
        if reply.status_code != 200:
            raise AlpacaError(*explain(reply.status_code))
        try:
            data = reply.json()
        except ValueError:
            raise AlpacaError("Alpaca sent a reply that could not be read.")
        with self.lock:
            if len(self.cache) > 500:
                self.cache.clear()
            self.cache[key] = (time.monotonic() + ttl, data)
        return data

    def snapshots(self, symbols):
        params = {"symbols": ",".join(symbols), "feed": "iex"}
        return self.get(DATA, "/v2/stocks/snapshots", params, ttl=10)

    def bars(self, symbols, timeframe, start, end, ttl=60):
        """All pages of historical bars, as {symbol: [bar, ...]}. Full market (SIP) data."""
        params = {"symbols": ",".join(symbols), "timeframe": timeframe, "start": start,
                  "end": end, "feed": "sip", "adjustment": "split", "limit": 10000}
        out = {}
        for _ in range(10):
            page = self.get(DATA, "/v2/stocks/bars", params, ttl=ttl)
            for symbol, bars in (page.get("bars") or {}).items():
                out.setdefault(symbol, []).extend(bars)
            token = page.get("next_page_token")
            if not token:
                return out
            params = {**params, "page_token": token}
        raise AlpacaError("That request returned too much data.")

    def clock(self):
        return self.get(REFERENCE, "/v2/clock", ttl=30)

    def assets(self):
        params = {"status": "active", "asset_class": "us_equity"}
        return self.get(REFERENCE, "/v2/assets", params, ttl=24 * 3600)


def explain(status):
    """Turn Alpaca's status code into a plain message for the screen."""
    return {
        400: ("Alpaca did not understand that request.", 400),
        401: ("Alpaca rejected your API keys. Check the .env file.", 502),
        403: ("Your Alpaca plan does not allow this data.", 502),
        429: ("Too many requests to Alpaca. Wait a minute.", 429),
    }.get(status, ("Alpaca is having a problem right now. Try again shortly.", 502))
