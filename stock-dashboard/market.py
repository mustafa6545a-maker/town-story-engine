"""Turns Alpaca's raw replies into the numbers shown on screen. Missing data stays None."""
import math
import statistics
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

NEW_YORK = ZoneInfo("America/New_York")
# range name: (bar size, days to look back, trading days to keep)
RANGES = {
    "1D": ("5Min", 8, 1),
    "5D": ("15Min", 12, 5),
    "1M": ("1Day", 31, None),
    "6M": ("1Day", 183, None),
    "1Y": ("1Day", 366, None),
    "5Y": ("1Week", 5 * 366, None),
}


def stamp(moment):
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def window(days, now=None):
    """Start and end times. The free plan needs full-market data to be 15+ minutes old."""
    now = now or datetime.now(timezone.utc)
    end = now - timedelta(minutes=16)
    # Rounded so that requests in the same minute share one cache entry.
    end = end.replace(second=0, microsecond=0)
    start = (end - timedelta(days=days)).replace(hour=0, minute=0)
    return stamp(start), stamp(end)


def ny_time(text):
    # Alpaca can send nanoseconds; seconds are all we need.
    utc = datetime.strptime(text[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
    return utc.astimezone(NEW_YORK)


def bar_date(bar):
    return ny_time(bar["t"]).date().isoformat()


def percent(new, old):
    if new is None or not old:
        return None
    return (new - old) / old * 100


def quote(symbol, snapshot, daily):
    """Latest price and the day's move. `daily` is a list of full-market daily bars."""
    snapshot = snapshot or {}
    trade = snapshot.get("latestTrade") or {}
    price, when = trade.get("p"), trade.get("t")
    if price is None and daily:
        price, when = daily[-1].get("c"), daily[-1].get("t")
    day = ny_time(when).date().isoformat() if when else None
    earlier = [b for b in daily if day and bar_date(b) < day]
    previous = earlier[-1]["c"] if earlier else None
    change = price - previous if price is not None and previous is not None else None
    return {"symbol": symbol, "price": price, "time": when, "previous_close": previous,
            "change": change, "change_percent": percent(price, previous)}


def statistics_for(daily):
    """Figures from about 14 months of full-market daily bars."""
    latest = daily[-1] if daily else {}
    closes = [b["c"] for b in daily]

    def since(days):
        if not daily:
            return None
        cutoff = (ny_time(latest["t"]).date() - timedelta(days=days)).isoformat()
        older = [b["c"] for b in daily if bar_date(b) <= cutoff]
        return percent(closes[-1], older[-1]) if older else None

    def year_to_date():
        if not daily:
            return None
        older = [b["c"] for b in daily if bar_date(b)[:4] < bar_date(latest)[:4]]
        return percent(closes[-1], older[-1]) if older else None

    year = []
    if daily:
        cutoff = (ny_time(latest["t"]).date() - timedelta(days=365)).isoformat()
        year = [b for b in daily if bar_date(b) > cutoff]
    moves = [math.log(b / a) for a, b in zip(closes[-31:], closes[-30:]) if a > 0 and b > 0]
    return {
        "date": bar_date(latest) if latest else None,
        "open": latest.get("o"),
        "high": latest.get("h"),
        "low": latest.get("l"),
        "volume": latest.get("v"),
        "vwap": latest.get("vw"),
        "average_volume_30d": statistics.fmean(b["v"] for b in daily[-31:-1]) if len(daily) > 30 else None,
        "high_52w": max((b["h"] for b in year), default=None),
        "low_52w": min((b["l"] for b in year), default=None),
        "sma_50": statistics.fmean(closes[-50:]) if len(closes) >= 50 else None,
        "sma_200": statistics.fmean(closes[-200:]) if len(closes) >= 200 else None,
        "volatility_30d": statistics.stdev(moves) * math.sqrt(252) * 100 if len(moves) >= 30 else None,
        "change_1w": since(7),
        "change_1m": since(30),
        "change_6m": since(182),
        "change_ytd": year_to_date(),
        "change_1y": since(365),
    }


def chart_points(bars, range_name):
    timeframe, _, sessions = RANGES[range_name]
    intraday = timeframe.endswith("Min")
    if intraday:  # regular trading hours only
        bars = [b for b in bars if (9, 30) <= (ny_time(b["t"]).hour, ny_time(b["t"]).minute) < (16, 0)]
        keep = sorted({bar_date(b) for b in bars})[-sessions:]
        bars = [b for b in bars if bar_date(b) in keep]
    points = []
    for b in bars:
        moment = ny_time(b["t"])
        # The chart library shows numbers as UTC, so shift to make it read as New York time.
        when = int(moment.timestamp() + moment.utcoffset().total_seconds()) if intraday else bar_date(b)
        points.append({"time": when, "open": b["o"], "high": b["h"], "low": b["l"],
                       "close": b["c"], "volume": b["v"]})
    return points
