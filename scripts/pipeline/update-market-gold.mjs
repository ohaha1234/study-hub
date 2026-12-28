import { load } from "cheerio";
import { get, run, read, save, today, log } from "./common.mjs";
const round = (n, d = 2) => Number(n.toFixed(d));
export const convert = (usd, fx) => round((usd * fx) / 31.1034768, 4);
const pct = (a, b) => round(100 * (a / b - 1));
export function check(a, b) {
  if (
    ![a, b].every((x) => Number.isFinite(x) && x > 0) ||
    Math.abs(a - b) >= a * 0.01
  )
    throw Error("missing quote or deviation >=1%");
  return a;
}
const json = async (url) => JSON.parse(await get(url));
const spot = (date) => "https://goldprice.org/gold-price-today/" + date;
const reference = (date) =>
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@" +
  date +
  "/v1/currencies/xau.json";
async function point(date, rate) {
  const [html, ref] = await Promise.all([
    get(spot(date)),
    json(reference(date)),
  ]);
  const t = load(html)("table").first().text().replace(/\s+/g, " ");
  if (ref.date !== date || !t.includes(date.replaceAll("-", "/")))
    throw Error("spot date mismatch");
  const value = check(
    Number(t.match(/Gold Price\s*([\d,.]+)/)?.[1].replaceAll(",", "")),
    ref.xau.usd,
  );
  const fx = check(rate.CNY, ref.xau.cny / ref.xau.usd);
  const cad = check(rate.CNY / rate.CAD, ref.xau.cny / ref.xau.cad);
  return { date, value, fx, cny: convert(value, fx), cad: round(cad, 5) };
}
async function index(m, symbol) {
  const url = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + m.symbol;
  const [csv, y] = await Promise.all([
    get(url),
    json(
      "https://query1.finance.yahoo.com/v8/finance/chart/%5E" +
        symbol +
        "?interval=1d&range=1mo",
    ),
  ]);
  const rows = csv
    .trim()
    .split("\n")
    .map((r) => r.split(","))
    .filter((r) => +r[1] > 0);
  const chart = y.chart.result[0];
  const [asOfDate, v] = rows.at(-1),
    i = chart.timestamp.findIndex((t) =>
      new Date(t * 1000).toISOString().startsWith(asOfDate),
    );
  if (
    asOfDate < m.asOfDate ||
    asOfDate > today() ||
    Date.parse(today()) - Date.parse(asOfDate) > 7 * 86400000
  )
    throw Error("stale index");
  return {
    ...m,
    asOfDate,
    value: check(+v, chart.indicators.quote[0].close[i]),
    change: pct(+v, +rows.at(-2)[1]),
    url,
    source: "FRED · Yahoo Finance 复核",
  };
}
function domestic(html, date, url) {
  const $ = load(html);
  const row = $("tr")
    .toArray()
    .map((r) =>
      $(r)
        .find("td")
        .toArray()
        .map((c) => $(c).text().trim()),
    )
    .find((r) => r[0] === date && r[1] === "Au99.99");
  if (!row) throw Error("missing SGE close");
  const value = +row[5],
    change = parseFloat(row[7]);
  if (!(value >= +row[4] && value <= +row[3])) throw Error("invalid SGE range");
  check(value, (value - Number(row[6])) * (1 + change / 100));
  return { asOfDate: date, value, change, url, source: "上金所 Au99.99" };
}
await run(import.meta, "market", async () => {
  const path = "data/market-gold.json",
    data = read(path),
    end = today(),
    start = new Date(Date.parse(end) - 21 * 86400000)
      .toISOString()
      .slice(0, 10);
  const fxUrl =
    "https://api.frankfurter.app/" +
    start +
    ".." +
    end +
    "?from=USD&to=CNY,CAD";
  const [{ rates }, sp, ndx] = await Promise.all([
    json(fxUrl),
    index(data.macro[0], "GSPC"),
    index(data.macro[1], "NDX"),
  ]);
  const dates = Object.keys(rates)
      .sort()
      .filter((d) => d < end)
      .slice(-6),
    date = dates.at(-1);
  if (
    dates.length !== 6 ||
    date < data.asOfDate ||
    Date.parse(end) - Date.parse(date) > 7 * 86400000
  )
    throw Error("stale quotation");
  const url =
    "https://www.sge.com.cn/sjzx/quotation_daily_new?end_date=" +
    date +
    "&start_date=" +
    date;
  // Both reports are from SGE. This catches date and column discrepancies,
  // not an error shared by the exchange's underlying data.
  const report =
    "https://en.sge.com.cn/data/data_daily_international_new?start_date=" +
    date +
    "&end_date=" +
    date;
  const [sge, other, points] = await Promise.all([
    get(url).then((s) => domestic(s, date, url)),
    get(report).then((s) => domestic(s, date, report)),
    Promise.all([dates[0], dates[4], date].map((d) => point(d, rates[d]))),
  ]);
  check(sge.value, other.value);
  const last = points.at(-1),
    prev = points.at(-2),
    first = points[0];
  data.asOfDate = date;
  data.gold.xauUsd = {
    ...data.gold.xauUsd,
    type: "spot",
    asOfDate: date,
    value: last.value,
    change: pct(last.value, prev.value),
    source: "GoldPrice.org · XAU/USD spot",
    url: spot(date),
    series: points.map(({ cad, ...p }) => p),
  };
  data.gold.cnyPerGram = {
    unit: "CNY/g",
    value: last.cny,
    source: "国际折算 · 同日美元汇率 ÷ 31.1034768",
    url: fxUrl,
    sge,
    premiumPct: pct(sge.value, last.cny),
  };
  data.macro = [
    sp,
    ndx,
    ...["fx", "cad"].map((k, i) => ({
      ...data.macro[i + 2],
      asOfDate: date,
      value: last[k],
      change: pct(last[k], prev[k]),
      source: "Frankfurter / ECB",
      url: fxUrl,
    })),
  ];
  data.dataNote =
    "采用最近已结束的 ECB 报价日。国际金价及汇率以 Currency API 同日参考值复核，上金所核对中英文日报。涨跌按各自上一有效观察日计算。";
  const review = ["value", "fx", "cad"].some(
    (k) => Math.abs(last[k] / first[k] - 1) > (k === "value" ? 0.03 : 0.015),
  );
  data.framework.regime = review
    ? "触发框架重评，待人工复核"
    : "未触发框架重评";
  data.framework.positionAssessment =
    first.date +
    " 至 " +
    date +
    "，五个观察日变动为黄金 " +
    pct(last.value, first.value) +
    "%，美元兑人民币 " +
    pct(last.fx, first.fx) +
    "%，加元兑人民币 " +
    pct(last.cad, first.cad) +
    "%。";
  data.framework.scenarios.forEach(
    (s, i) =>
      (s.watchAction = [
        "复核实际收益率走势",
        "拆分汇率与金价影响",
        "核对境内外价差及流动性",
      ][i]),
  );
  if (JSON.stringify(data) === JSON.stringify(read(path))) return;
  data.updatedAt = new Date().toISOString();
  save(path, data);
  log(
    date +
      " spot " +
      last.value +
      " SGE " +
      sge.value +
      " premium " +
      data.gold.cnyPerGram.premiumPct +
      "% " +
      data.framework.regime,
    review,
  );
});
