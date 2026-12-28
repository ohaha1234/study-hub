import market from "../../../data/market-gold.json";
import { Digests } from "../radar/cards";
import Ledger from "./ledger";
const {
  gold: { xauUsd: x, cnyPerGram: y },
  framework: f,
} = market;
const pct = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2) + "%";
function Trend({ field }: { field: "value" | "cny" }) {
  const values = x.series.map((p) => p[field]),
    min = Math.min(...values),
    span = Math.max(...values) - min || 1;
  const points = values.map((v, i) => [
    4 + (292 * i) / Math.max(1, values.length - 1),
    63 - (54 * (v - min)) / span,
  ]);
  return (
    <>
      <svg viewBox="0 0 300 72" role="img" aria-label={values.join(" → ")}>
        <path d="M4 63H296 M4 36H296 M4 9H296" stroke="var(--line)" />
        <polyline fill="none" stroke="currentColor" points={points.join(" ")} />
        {points.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="3.5" fill="currentColor">
            <title>{values[i]}</title>
          </circle>
        ))}
      </svg>
      <div className="flex justify-between">
        {x.series.map((p) => (
          <small key={p.date}>
            {p.date.slice(5)}
            <br />
            {p[field]}
          </small>
        ))}
      </div>
    </>
  );
}
export default function Invest() {
  return (
    <div className="v7">
      <span className="eyebrow">02 / GOLD & MARKETS</span>
      <header>
        <h1>投资与黄金看板</h1>
        <a href="#ledger">本机账本 ↓</a>
      </header>
      <article className="panel v7-gold">
        <header>
          <strong>{market.asOfDate} · 收盘锚点</strong>
          <small>独立纵轴 · 仅展示关键日期</small>
        </header>
        <div className="v7-grid">
          {[x, y].map((q, i) => (
            <div key={q.unit}>
              <small>
                {i ? "国际金价折算 · CNY/g" : "XAU/USD · spot · USD/oz"}
              </small>
              <h2>
                {q.value.toFixed(2)}{" "}
                <small>
                  {i
                    ? pct(100 * (q.value / x.series.at(-2)!.cny - 1))
                    : pct(x.change)}
                </small>
              </h2>
              <Trend field={i ? "cny" : "value"} />
              <a href={q.url}>{q.source} ↗</a>
            </div>
          ))}
        </div>
        <a href={y.sge.url}>
          {y.sge.source}　{y.sge.value} 元/克 · {pct(y.sge.change)} ↗
        </a>
        <p>
          境内溢价 {pct(100 * (y.sge.value / y.value - 1))}
          （同日参考，收盘时点不同）
        </p>
        <p>
          <small>
            {market.dataNote} 更新于{" "}
            {market.updatedAt.slice(0, 16).replace("T", " ")} UTC。
          </small>
        </p>
      </article>
      <h2>宏观锚点</h2>
      <div className="v7-grid macro">
        {market.macro.map((m) => (
          <article className="panel" key={m.symbol}>
            <b>{m.name}</b>
            <h3>
              {m.value} <small>{pct(m.change)}</small>
            </h3>
            <small>{m.roleNote}</small>
            <br />
            <a href={m.url}>
              {m.asOfDate} · {m.source} ↗
            </a>
          </article>
        ))}
      </div>
      <article className="panel" id="discipline">
        <strong>配置纪律 · 情景推演</strong>
        <h2>{f.regime}</h2>
        <p>{f.positionAssessment}</p>
        <ol>
          {f.drivers.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <table>
          <thead>
            <tr>
              <th>情景</th>
              <th>触发条件</th>
              <th>观察动作</th>
              <th>风险边界</th>
            </tr>
          </thead>
          <tbody>
            {f.scenarios.map((s) => (
              <tr key={s.name}>
                <th>
                  {s.name}
                  <br />
                  <small>{s.probabilityLabel}</small>
                </th>
                <td>{s.trigger}</td>
                <td>{s.watchAction}</td>
                <td>{s.riskBoundary}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>决策前检查</h3>
        {f.disciplineChecklist.map((t) => (
          <label key={t}>
            <input type="checkbox" />
            {t}
          </label>
        ))}
        <small>{f.disclaimer}</small>
      </article>
      <Ledger />
      <h2 id="finance">金融与宏观代听</h2>
      <Digests domain="invest" />
    </div>
  );
}
