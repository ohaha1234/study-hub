"use client";
import { useState, useEffect } from "react";
import { Check } from "lucide-react";

import { api, useList, toast, report, Modal, Form } from "../ui";
import { Listen, usePlayer } from "../player";
import type { Track, Topic, Article } from "@/lib/models";
export function Menu({ domain }: { domain?: string }) {
  const store = "selected" + (domain ? ":" + domain : "");
  const rows = useList<Article>("articles").filter(
      (a) => !domain || a.topic === domain,
    ),
    topics = useList<Topic>("topics"),
    tracks = useList<Track>("briefings").filter(
      (t) => !domain || t.topic === domain,
    ),
    p = usePlayer();
  const [pool, set] = useState(true),
    [filter, choose] = useState(domain || "全部"),
    [ids, select] = useState<string[]>([]),
    [lang, language] = useState("zh-CN"),
    [show, open] = useState(false),
    [busy, wait] = useState(false);
  useEffect(() => {
    select(JSON.parse(localStorage.getItem(store) || "[]"));
    function hash() {
      if (location.hash && !domain) {
        set(false);
        requestAnimationFrame(() =>
          document.getElementById(location.hash.slice(1))?.scrollIntoView(),
        );
      }
    }
    hash();
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, [domain, store]);
  function save(list: string[]) {
    select(list);
    localStorage.setItem(store, JSON.stringify(list));
  }
  async function run() {
    wait(true);
    try {
      await api("briefings", "POST", {
        ids: selected.map((a) => a.id),
        lang,
      });
      save([]);
      set(false);
      requestAnimationFrame(() =>
        document.querySelector(".seg")?.scrollIntoView(),
      );
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  const groups = (domain ? [domain] : topics.map((t) => t.name)).filter(
    (n) => filter === "全部" || n === filter,
  );
  const selected = rows.filter((a) => ids.includes(a.id));
  return (
    <>
      <div className="seg">
        <button aria-pressed={pool} onClick={() => set(true)}>
          今日点菜
        </button>
        <button aria-pressed={!pool} onClick={() => set(false)}>
          我的音频简报
        </button>
      </div>
      {pool ? (
        <>
          {domain ? (
            <button className="action self-start" onClick={() => open(true)}>
              ＋ 添加文章
            </button>
          ) : (
            <header>
              <div className="flex flex-wrap gap-2">
                {["全部", ...topics.map((t) => t.name)].map((v) => (
                  <button
                    className="chip"
                    key={v}
                    aria-pressed={filter === v}
                    onClick={() => choose(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="flex gap-4">
                <small>本机素材 · 可手动更新</small>{" "}
                <button onClick={() => open(true)}>＋ 添加文章</button>
              </div>
            </header>
          )}
          <div className="stack">
            {groups.map((name) => (
              <section className="panel" key={name}>
                <h3
                  style={{ color: topics.find((t) => t.name === name)?.color }}
                >
                  {name}
                </h3>
                {rows
                  .filter((a) => a.topic === name)

                  .map((a) => (
                    <div key={a.id} className="item">
                      <button
                        className="choice"
                        aria-pressed={ids.includes(a.id)}
                        onClick={() =>
                          save(
                            ids.includes(a.id)
                              ? ids.filter((x) => x !== a.id)
                              : [...ids, a.id],
                          )
                        }
                      >
                        <span>{a.title}</span>
                        <i>{ids.includes(a.id) && <Check size={14} />}</i>
                      </button>
                      <p>{a.summary}</p>
                      <small>
                        {a.url ? (
                          <a href={a.url} target="_blank">
                            {a.source} ↗
                          </a>
                        ) : (
                          a.source
                        )}
                        　·　约 {a.minutes} 分钟
                      </small>
                    </div>
                  ))}
                {!rows.some((a) => a.topic === name) && (
                  <button
                    onClick={() => {
                      choose(name);
                      open(true);
                    }}
                  >
                    ＋ 添加文章
                  </button>
                )}
              </section>
            ))}
          </div>
          {!!selected.length && (
            <div className="order">
              <span>已选 {selected.length} 条</span>
              {
                <>
                  <select
                    value={lang}
                    onChange={(e) => language(e.target.value)}
                  >
                    <option value="zh-CN">中文</option>
                    <option value="en-US">English</option>
                  </select>
                  <button disabled={busy} onClick={() => run()}>
                    生成专属音频简报
                  </button>
                </>
              }
            </div>
          )}
          {selected.some((a) =>
            lang === "en-US" ? !a.en : !/[一-龥]/.test(a.title + a.summary),
          ) && <small>部分条目没有对应译稿，将按原文语言朗读。</small>}
          {show && (
            <Modal title="添加文章或链接" close={() => open(false)}>
              <Form
                save={async (p) => {
                  await api("articles", "POST", p);
                  choose(p.topic);
                  open(false);
                }}
              >
                <select name="topic" defaultValue={filter}>
                  {topics
                    .filter((t) => !domain || t.name === domain)
                    .map((t) => (
                      <option key={t.id}>{t.name}</option>
                    ))}
                </select>
                <input name="title" placeholder="文章标题" />
                <input type="url" name="url" placeholder="https://" />
                <textarea
                  name="summary"
                  placeholder="播报摘要（仅填链接时只播报站名）"
                />
                <textarea name="en" placeholder="英文播报稿（可选）" />
              </Form>
            </Modal>
          )}
        </>
      ) : (
        <>
          {!tracks.length && (
            <button className="panel" onClick={() => set(true)}>
              去选几条资讯，生成第一份简报 →
            </button>
          )}
          {tracks.map((t) => (
            <section className="panel" key={t.id} id={t.id}>
              <header>
                <h3>{t.title}</h3>
                <Listen t={t} />
              </header>
              <small>
                {new Date(t.time!).toLocaleString()} · {t.lang}
              </small>
              {t.lines.map((l, i) => (
                <button
                  className={
                    "line " +
                    (p.track?.id === t.id && p.index === i ? "current" : "")
                  }
                  key={i}
                  onClick={() => p.play(t, i)}
                >
                  {l.text}
                </button>
              ))}
            </section>
          ))}
        </>
      )}
    </>
  );
}
export default function Briefings() {
  return (
    <div className="stack">
      <h1>领域近况</h1>
      <Menu />
    </div>
  );
}
