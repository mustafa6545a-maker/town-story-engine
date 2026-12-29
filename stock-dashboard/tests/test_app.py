"""Offline tests with fake Alpaca replies. Run:  python -m pytest tests"""
import sys
from datetime import datetime, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import market  # noqa: E402
from alpaca import DATA, AlpacaClient  # noqa: E402
from app import create_app  # noqa: E402

SECRET = "super-secret-value"


def bar(time, close, volume=100):
    return {"t": time, "o": close, "h": close + 1, "l": close - 1, "c": close, "v": volume, "vw": close}


class Reply:
    def __init__(self, status, body):
        self.status_code, self.body = status, body

    def json(self):
        return self.body


class FakeSession:
    def __init__(self, status=200):
        self.status, self.calls = status, []

    def get(self, url, params=None, headers=None, timeout=None):
        self.calls.append((url, dict(params or {})))
        if self.status != 200:
            return Reply(self.status, {"message": "nope " + SECRET})
        if url.endswith("/snapshots"):
            if "ZZZZ" in params["symbols"]:
                return Reply(200, {})
            return Reply(200, {"AAPL": {"latestTrade": {"p": 110.0, "t": "2026-10-20T15:00:00.123456789Z"}}})
        if url.endswith("/bars"):
            if "ZZZZ" in params["symbols"]:
                return Reply(200, {"bars": {}, "next_page_token": None})
            if "page_token" not in params:
                return Reply(200, {"bars": {"AAPL": [bar("2026-10-16T04:00:00Z", 90)]}, "next_page_token": "2"})
            return Reply(200, {"bars": {"AAPL": [bar("2026-10-19T04:00:00Z", 100)]}, "next_page_token": None})
        if url.endswith("/assets"):
            return Reply(200, [{"symbol": "AAPL", "name": "Apple Inc.", "exchange": "NASDAQ"}])
        return Reply(200, {"is_open": True, "next_open": "x", "next_close": "y", "timestamp": "z"})


def make(status=200, key="key-id"):
    session = FakeSession(status)
    app = create_app(AlpacaClient(key, SECRET if key else "", session))
    return app.test_client(), session


def test_change_is_measured_from_previous_close_across_pages():
    web, _ = make()
    q = web.get("/api/quotes?symbols=aapl").get_json()["quotes"][0]
    assert (q["price"], q["previous_close"], q["change"]) == (110, 100, 10)
    assert q["change_percent"] == pytest.approx(10)


def test_unknown_symbol_and_bad_input():
    web, _ = make()
    assert web.get("/api/stock/ZZZZ").status_code == 404
    assert web.get("/api/history/ZZZZ?range=1D").get_json()["points"] == []
    assert web.get("/api/quotes?symbols=ZZZZ").get_json()["quotes"][0]["price"] is None
    assert web.get("/api/quotes?symbols=$$$").status_code == 400
    assert web.get("/api/quotes").status_code == 400
    assert web.get("/api/history/AAPL?range=10Y").status_code == 400


@pytest.mark.parametrize("status", [401, 403, 429, 500])
def test_alpaca_errors_are_plain_and_leak_nothing(status):
    web, _ = make(status)
    reply = web.get("/api/stock/AAPL")
    assert reply.status_code in (429, 502)
    assert reply.get_json()["error"]
    assert SECRET not in reply.get_data(as_text=True)


def test_missing_keys():
    web, session = make(key="")
    assert web.get("/api/clock").status_code == 503
    assert session.calls == []


def test_keys_never_reach_the_browser():
    web, _ = make()
    for url in ["/", "/static/app.js", "/api/stock/AAPL", "/api/search?q=app", "/api/clock"]:
        text = web.get(url).get_data(as_text=True)
        assert SECRET not in text and "key-id" not in text


def test_no_order_or_account_paths_and_no_writes():
    client = AlpacaClient("a", "b", FakeSession())
    with pytest.raises(ValueError):
        client.get(DATA, "/v2/orders")
    app = create_app(client)
    assert all(rule.methods <= {"GET", "HEAD", "OPTIONS"} for rule in app.url_map.iter_rules())


def test_full_market_requests_are_at_least_15_minutes_old():
    _, end = market.window(1, datetime(2026, 10, 20, 15, 0, 30, tzinfo=timezone.utc))
    assert end == "2026-10-20T14:44:00Z"


def test_intraday_chart_keeps_only_last_regular_session():
    bars = [bar("2026-10-19T15:00:00Z", 1), bar("2026-10-20T12:00:00Z", 2),
            bar("2026-10-20T13:30:00Z", 3), bar("2026-10-20T20:00:00Z", 4)]
    points = market.chart_points(bars, "1D")
    assert [p["close"] for p in points] == [3]
    assert datetime.fromtimestamp(points[0]["time"], timezone.utc).strftime("%H:%M") == "09:30"


def test_statistics_with_no_data_stay_empty():
    assert all(v is None for v in market.statistics_for([]).values())
