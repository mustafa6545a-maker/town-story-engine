"use strict";
// The browser only ever talks to our own Flask server, so it never sees the Alpaca keys.
const $ = (id) => document.getElementById(id);
const RANGES = ["1D", "5D", "1M", "6M", "1Y", "5Y"];
const SYMBOL = /^[A-Z]{1,6}([.\-][A-Z]{1,2})?$/;

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing */ }
}

let symbol = load("symbol", "AAPL");
if (typeof symbol !== "string" || !SYMBOL.test(symbol)) symbol = "AAPL";
let watchlist = load("watchlist", ["AAPL", "MSFT", "NVDA", "TSLA"]);
watchlist = Array.isArray(watchlist) ? watchlist.filter((s) => SYMBOL.test(s)).slice(0, 30) : [];
let range = "1M";
let style = "area";
let marketOpen = false;

const money = (v) => v == null ? "—" : "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v, unit = "") => v == null ? "—" : (v > 0 ? "+" : "") + v.toFixed(2) + unit;
const big = (v) => v == null ? "—" : Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
const tone = (v) => v == null || v === 0 ? "muted" : v > 0 ? "up" : "down";
const when = (t) => t ? new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const problems = new Map();
function report(part, message) {
  if (message) problems.set(part, message); else problems.delete(part);
  $("error").textContent = [...new Set(problems.values())].join(" ");
  $("error").hidden = problems.size === 0;
}

async function api(url) {
  let response;
  try { response = await fetch(url); } catch { throw new Error("The dashboard server is not running."); }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Something went wrong.");
  return body;
}

// ----- chart -----
const chart = LightweightCharts.createChart($("chart"), {
  autoSize: true,
  layout: { background: { color: "transparent" }, textColor: "#8b98ad", attributionLogo: true },
  grid: { vertLines: { color: "#1c2535" }, horzLines: { color: "#1c2535" } },
  rightPriceScale: { borderVisible: false },
  timeScale: { borderVisible: false, timeVisible: true },
});
let priceSeries = null;
const volumeSeries = chart.addSeries(LightweightCharts.HistogramSeries, { priceScaleId: "volume", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
let shownChart = "";

function drawChart(points) {
  if (priceSeries) chart.removeSeries(priceSeries);
  priceSeries = style === "candles"
    ? chart.addSeries(LightweightCharts.CandlestickSeries, { upColor: "#22c58b", downColor: "#ff5d6c", borderVisible: false, wickUpColor: "#22c58b", wickDownColor: "#ff5d6c" })
    : chart.addSeries(LightweightCharts.AreaSeries, { lineColor: "#4f8cff", topColor: "rgba(79,140,255,.35)", bottomColor: "rgba(79,140,255,0)" });
  priceSeries.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });
  priceSeries.setData(style === "candles" ? points : points.map((p) => ({ time: p.time, value: p.close })));
  volumeSeries.setData(points.map((p) => ({ time: p.time, value: p.volume, color: p.close >= p.open ? "rgba(34,197,139,.4)" : "rgba(255,93,108,.4)" })));
}

function chartMessage(text) {
  $("chart-message").textContent = text;
  $("chart-message").hidden = !text;
  $("chart").style.visibility = text ? "hidden" : "visible";
}

async function refreshChart() {
  const wanted = `${symbol} ${range} ${style}`;
  if (wanted !== shownChart) chartMessage("Loading chart…");
  try {
    const data = await api(`/api/history/${encodeURIComponent(symbol)}?range=${range}`);
    if (wanted !== `${symbol} ${range} ${style}`) return; // the user moved on
    drawChart(data.points);
    chartMessage(data.points.length ? "" : "No price history for this range.");
    if (wanted !== shownChart) chart.timeScale().fitContent();
    shownChart = wanted;
    report("chart");
  } catch (error) {
    if (wanted !== `${symbol} ${range} ${style}`) return;
    if (wanted !== shownChart) chartMessage("Chart unavailable.");
    report("chart", error.message);
  }
}

// ----- selected stock -----
function showStock(data) {
  const q = data.quote, s = data.stats;
  $("name").textContent = [data.name, data.exchange].filter(Boolean).join(" · ");
  $("price").textContent = money(q.price);
  $("change").textContent = `${signed(q.change)} (${signed(q.change_percent, "%")})`;
  $("change").className = tone(q.change);
  $("price-time").textContent = q.time ? "Last trade " + when(q.time) : "No recent trade";
  const rows = [
    ["Previous close", money(q.previous_close)], ["Open", money(s.open)],
    ["Day high", money(s.high)], ["Day low", money(s.low)],
    ["Volume", big(s.volume)], ["Avg volume (30 days)", big(s.average_volume_30d)],
    ["52-week high", money(s.high_52w)], ["52-week low", money(s.low_52w)],
    ["Average price (VWAP)", money(s.vwap)], ["50-day average", money(s.sma_50)],
    ["200-day average", money(s.sma_200)], ["Volatility (yearly)", s.volatility_30d == null ? "—" : s.volatility_30d.toFixed(1) + "%"],
    ["1 week", s.change_1w], ["1 month", s.change_1m], ["6 months", s.change_6m],
    ["Year to date", s.change_ytd], ["1 year", s.change_1y],
  ];
  $("stats").replaceChildren(...rows.map(([label, value]) => {
    const box = el("div");
    const isMove = typeof value === "number" || value === null;
    box.append(el("dt", null, label), el("dd", isMove ? tone(value) : null, isMove ? signed(value, "%") : value));
    return box;
  }));
}

async function refreshStock() {
  const wanted = symbol;
  try {
    const data = await api(`/api/stock/${encodeURIComponent(wanted)}`);
    if (wanted !== symbol) return;
    showStock(data);
    report("stock");
    $("updated").textContent = "Updated " + new Date().toLocaleTimeString() + ".";
  } catch (error) {
    if (wanted === symbol) report("stock", error.message);
  }
}

function select(next) {
  symbol = next;
  save("symbol", symbol);
  $("symbol").textContent = symbol;
  for (const id of ["price"]) $(id).textContent = "—";
  for (const id of ["name", "change", "price-time", "stats"]) $(id).textContent = "";
  updateFollow();
  refreshStock();
  refreshChart();
}

// ----- watchlist and overview -----
function updateFollow() {
  const followed = watchlist.includes(symbol);
  $("follow").textContent = followed ? "★ Following" : "☆ Add to watchlist";
  $("follow").classList.toggle("active", followed);
}

function setWatchlist(next) {
  watchlist = next;
  save("watchlist", watchlist);
  updateFollow();
  refreshWatchlist();
}

function drawWatchlist(quotes) {
  const bySymbol = new Map(quotes.map((q) => [q.symbol, q]));
  $("watch-empty").hidden = watchlist.length > 0;
  $("watchlist").replaceChildren(...watchlist.map((s) => {
    const q = bySymbol.get(s) || {};
    const item = el("li");
    const pick = el("button", "pick");
    pick.type = "button";
    pick.onclick = () => select(s);
    const right = el("span");
    right.append(el("div", null, money(q.price)), el("div", tone(q.change_percent), signed(q.change_percent, "%")));
    pick.append(el("strong", null, s), right);
    const remove = el("button", "remove", "✕");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove " + s);
    remove.onclick = () => setWatchlist(watchlist.filter((x) => x !== s));
    item.append(pick, remove);
    return item;
  }));
}

async function refreshWatchlist() {
  if (!watchlist.length) { drawWatchlist([]); report("watchlist"); return; }
  try {
    const data = await api("/api/quotes?symbols=" + encodeURIComponent(watchlist.join(",")));
    drawWatchlist(data.quotes);
    report("watchlist");
  } catch (error) {
    if (!$("watchlist").children.length) drawWatchlist([]);
    report("watchlist", error.message);
  }
}

async function refreshOverview() {
  try {
    const data = await api("/api/overview");
    $("overview").replaceChildren(...data.quotes.map((q) => {
      const card = el("button", "card");
      card.type = "button";
      card.onclick = () => select(q.symbol);
      card.append(el("span", "muted", `${q.label} (${q.symbol})`), el("strong", null, money(q.price)),
        el("span", tone(q.change_percent), signed(q.change_percent, "%")));
      return card;
    }));
    report("overview");
  } catch (error) {
    report("overview", error.message);
  }
}

async function refreshClock() {
  try {
    const clock = await api("/api/clock");
    marketOpen = clock.is_open;
    $("market-status").textContent = marketOpen ? "Market open · closes " + when(clock.next_close) : "Market closed · opens " + when(clock.next_open);
    $("market-status").classList.toggle("open", marketOpen);
  } catch {
    $("market-status").textContent = "Market status unavailable";
  }
}

// ----- search -----
let searchTimer, searchNumber = 0, found = [];
function closeSearch() { $("results").hidden = true; found = []; searchNumber++; clearTimeout(searchTimer); }

function choose(value) {
  closeSearch();
  $("search-input").value = "";
  select(value);
}

$("search-input").addEventListener("input", () => {
  clearTimeout(searchTimer);
  found = [];
  const text = $("search-input").value.trim();
  const number = ++searchNumber;
  if (!text) { $("results").hidden = true; return; }
  searchTimer = setTimeout(async () => {
    let items;
    try {
      const data = await api("/api/search?q=" + encodeURIComponent(text));
      if (number !== searchNumber) return;
      found = data.results;
      items = found.map((r) => {
        const button = el("button");
        button.type = "button";
        button.append(el("strong", null, r.symbol), el("span", "muted", r.name));
        button.onclick = () => choose(r.symbol);
        return button;
      });
      if (!items.length) items = [el("span", "muted", "No matching stock.")];
    } catch (error) {
      if (number !== searchNumber) return;
      items = [el("span", "muted", error.message)];
    }
    $("results").replaceChildren(...items.map((node) => { const li = el("li"); li.append(node); return li; }));
    $("results").hidden = false;
  }, 250);
});

$("search").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("search-input").value.trim().toUpperCase();
  const exact = found.find((r) => r.symbol === text) || found[0];
  if (exact) choose(exact.symbol);
  else if (SYMBOL.test(text)) choose(text);
});
document.addEventListener("click", (event) => { if (!$("search").contains(event.target)) closeSearch(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeSearch(); });

// ----- controls -----
for (const name of RANGES) {
  const button = el("button", name === range ? "active" : null, name);
  button.type = "button";
  button.onclick = () => {
    range = name;
    for (const b of $("ranges").children) b.classList.toggle("active", b === button);
    refreshChart();
  };
  $("ranges").append(button);
}
for (const button of document.querySelectorAll("[data-style]")) {
  button.onclick = () => {
    style = button.dataset.style;
    for (const b of document.querySelectorAll("[data-style]")) b.classList.toggle("active", b === button);
    refreshChart();
  };
}
$("follow").onclick = () => {
  if (watchlist.includes(symbol)) setWatchlist(watchlist.filter((s) => s !== symbol));
  else if (watchlist.length < 30) setWatchlist([...watchlist, symbol]);
  else report("follow", "The watchlist holds up to 30 stocks.");
};

// ----- automatic updates: every 15s while the market is open, every 60s when closed -----
let tick = 0;
function refreshAll() {
  refreshStock(); refreshWatchlist(); refreshOverview();
}
setInterval(() => {
  if (document.hidden) return;
  tick++;
  if (tick % 4 === 0) { refreshClock(); refreshChart(); }
  if (marketOpen || tick % 4 === 0) refreshAll();
}, 15000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { refreshClock(); refreshAll(); refreshChart(); }
});

refreshClock();
select(symbol);
refreshWatchlist();
refreshOverview();
