"use client";
import { useState } from "react";
import { Digests, Filter, Terms } from "./cards";
import Column from "./story";
import radar from "../../../data/industry-radar.json";
import type { RadarFeed } from "@/lib/hub-models";
const tabs = {
  ai: "AI 与效率",
  kyh: "健康险 (KYH)",
  auto: "智能驾驶 · 车险",
  biz: "商业战略",
};
export default function Radar() {
  const [tab, set] = useState("ai"),
    [filter, choose] = useState("全部");
  const rows = (radar as RadarFeed).items.filter((x) => x.tab === tab);
  return (
    <div className="v7">
      <span className="eyebrow">01 / RADAR</span>
      <h1>行业与 AI 雷达</h1>
      <div className="v7-tabs">
        {Object.entries(tabs).map(([id, label]) => (
          <button
            key={id}
            aria-pressed={id === tab}
            onClick={() => {
              set(id);
              choose("全部");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "ai" || tab === "biz" ? (
        <Digests domain={tab} key={tab} />
      ) : (
        <>
          {tab === "kyh" ? (
            <Column />
          ) : (
            <Filter
              values={Array.from(new Set(rows.map((r) => r.category)))}
              value={filter}
              set={choose}
            />
          )}
          {rows
            .filter((r) => filter === "全部" || filter === r.category)
            .map((r) => (
              <article className="panel" key={r.id}>
                <strong>{r.category}</strong>
                <h2>{r.title}</h2>
                <p>{r.coreFact}</p>
                <p>
                  <b>机制　</b>
                  {r.mechanism}
                </p>
                <p className="v7-note">{r.implication}</p>
                <a href={r.url} target="_blank" rel="noreferrer">
                  {r.source} · {r.date} ↗
                </a>
                {r.mineablePhrases && (
                  <Terms
                    phrases={r.mineablePhrases}
                    title={r.title}
                    id={r.id}
                  />
                )}
              </article>
            ))}
        </>
      )}
    </div>
  );
}
