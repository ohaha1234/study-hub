"use client";
import { useState } from "react";
import { BookmarkPlus } from "lucide-react";
import feed from "../../../data/digests.json";
import { mine } from "@/lib/mining";
import { read, write } from "@/lib/storage/learning";
import type { Phrase, Domain, DigestFeed } from "@/lib/hub-models";
import { toast, report } from "../ui";

export function Terms({
  phrases,
  id,
  title,
}: {
  phrases: Phrase[];
  id: string;
  title: string;
}) {
  function save(p: Phrase) {
    try {
      const before = read(),
        db = structuredClone(before);
      if (!mine(db, p, { id, title })) return toast("已在词库/复习曲线");
      write(db, before);
      toast("已送入英语采矿 · 加入复习曲线");
    } catch (e) {
      report(e);
    }
  }
  return phrases.map((p) => (
    <div className="v7-term" key={p.word}>
      <div>
        <b>{p.word}</b> · {p.meaning}
        <br />
        <small>{p.example}</small>
      </div>
      <button onClick={() => save(p)}>
        <BookmarkPlus />
        送入英语采矿
      </button>
    </div>
  ));
}
export function Filter({
  values,
  value,
  set,
}: {
  values: string[];
  value: string;
  set: (x: string) => void;
}) {
  return (
    <div className="v7-filter">
      {["全部", ...values].map((x) => (
        <button key={x} aria-pressed={value === x} onClick={() => set(x)}>
          {x}
        </button>
      ))}
    </div>
  );
}
export function Digests({ domain }: { domain: Domain }) {
  const [filter, set] = useState("全部");
  const items = (feed as DigestFeed).items.filter((d) => d.domain === domain);
  return (
    <>
      {domain === "ai" && (
        <Filter
          values={Array.from(new Set(items.map((x) => x.channelName)))}
          value={filter}
          set={set}
        />
      )}
      {items
        .filter((x) => filter === "全部" || filter === x.channelName)
        .map((d) => (
          <article className="panel" key={d.id}>
            <header>
              <strong>{d.channelName}</strong>
              <small>
                {d.publishedAt} ·{" "}
                {d.durationMinutes ? d.durationMinutes + " min" : "时长待核实"}
              </small>
            </header>
            <h2>{d.coreTakeaway}</h2>
            <ol>
              {d.takeaways.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
            <p className="v7-note">{d.actionablePrompt}</p>
            <p>
              <b>原声精听 · {d.listenAnchor.range}</b>
              <br />
              {d.listenAnchor.why}
            </p>
            <a href={d.url} target="_blank" rel="noreferrer">
              {d.episodeTitle} ↗
            </a>
            <Terms
              phrases={d.mineablePhrases}
              id={d.id}
              title={d.channelName + " · " + d.episodeTitle}
            />
          </article>
        ))}
    </>
  );
}
