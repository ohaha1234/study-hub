"use client";
import { useEffect, useRef, useState } from "react";
import type { Episode, Stories } from "@/lib/hub-models";
import stories from "../../../data/kyh-stories.json";
import { Terms } from "./cards";

function Voice({ episode: e }: { episode: Episode }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]),
    [index, select] = useState(0),
    [rate, speed] = useState(1),
    [dual, toggle] = useState(false),
    [state, set] = useState<"idle" | "playing" | "paused">("idle"),
    [error, fail] = useState("");
  const epoch = useRef(0),
    part = useRef(0);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const refresh = () => setVoices(synth.getVoices());
    const release = () => {
      epoch.current++;
      synth.cancel();
      set("idle");
    };
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    window.addEventListener("pagehide", release);
    return () => {
      release();
      synth.removeEventListener("voiceschanged", refresh);
      window.removeEventListener("pagehide", release);
    };
  }, []);
  const zh =
      voices.find((v) => /^zh[-_]CN/i.test(v.lang)) ||
      voices.find((v) => /^zh/i.test(v.lang)),
    en = voices.find((v) => /^en/i.test(v.lang));
  function stop() {
    epoch.current++;
    window.speechSynthesis?.cancel();
    set("idle");
    part.current = 0;
  }
  function play(i: number, start = 0, playbackRate = rate) {
    stop();
    fail("");
    select(i);
    if (!zh) return;
    const token = epoch.current;
    set("playing");
    function speak(section: number, n: number) {
      if (token !== epoch.current) return;
      if (section === e.sections.length) {
        stop();
        select(0);
        return;
      }
      const lines = (
        e.sections[section].listenScript.match(/[^。！？]+[。！？]?/g) || []
      ).map((text) => ({ text, voice: zh! }));
      if (dual && en && section === e.sections.length - 1)
        for (const t of e.mineableTerms)
          lines.push(
            { text: t.word, voice: en },
            { text: t.meaning, voice: zh! },
            { text: t.example, voice: en },
          );
      if (n >= lines.length) {
        speak(section + 1, 0);
        return;
      }
      select(section);
      part.current = n;
      const { text, voice } = lines[n],
        u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = playbackRate;
      u.onend = () => speak(section, n + 1);
      u.onerror = () => {
        if (token === epoch.current) {
          stop();
          fail("朗读中断，请检查语音包或网络后重试。");
        }
      };
      window.speechSynthesis.speak(u);
    }
    speak(i, start);
  }
  return (
    <div className="v7-player">
      <header>
        <b>
          通勤听 · 第 {index + 1} / {e.sections.length} 节
        </b>
        <small>{dual ? "文末双语复习" : "中文朗读"}</small>
      </header>
      <select
        aria-label="分节跳转"
        value={index}
        onChange={(x) => {
          const i = +x.target.value;
          if (state === "playing") play(i);
          else {
            stop();
            select(i);
          }
        }}
      >
        {e.sections.map((s, i) => (
          <option key={s.id} value={i}>
            {i + 1} · {s.heading}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        <button
          className="primary"
          disabled={!zh}
          onClick={() => {
            if (state === "playing") {
              epoch.current++;
              window.speechSynthesis.cancel();
              set("paused");
            } else play(index, part.current);
          }}
        >
          {state === "playing" ? "暂停" : state === "paused" ? "继续" : "播放"}
        </button>
        <select
          aria-label="播放倍速"
          value={rate}
          onChange={(x) => {
            speed(+x.target.value);
            if (state === "playing") play(index, part.current, +x.target.value);
          }}
        >
          {[0.8, 1, 1.25, 1.5, 1.75].map((r) => (
            <option value={r} key={r}>
              {r === 1 ? "1.0" : r}×
            </option>
          ))}
        </select>
        <button
          disabled={!en}
          aria-pressed={dual}
          onClick={() => {
            stop();
            toggle(!dual);
          }}
        >
          双语复习
        </button>
      </div>
      {(!zh || error || !en) && (
        <small role="status">
          {error ||
            (!zh
              ? "未检测到中文语音，请安装中文语音包或阅读下方文稿。"
              : "缺少英文语音，暂用中文朗读。")}
        </small>
      )}
    </div>
  );
}
function Story({ e }: { e: Episode }) {
  const [fallback, setFallback] = useState(false);
  return (
    <div className="v7-story">
      <p>{e.hook}</p>
      {e.audioUrl && !fallback ? (
        <>
          <audio
            onError={() => setFallback(true)}
            controls
            preload="none"
            src={
              e.audioUrl.startsWith("/")
                ? (process.env.NEXT_PUBLIC_BASE_PATH || "") + e.audioUrl
                : e.audioUrl
            }
          />
          <button onClick={() => setFallback(true)}>
            切换至分节朗读与双语复习
          </button>
        </>
      ) : (
        <Voice episode={e} />
      )}
      {e.sections.map((s, i) => (
        <section key={s.id}>
          <h3>
            0{i + 1}　{s.heading}
          </h3>
          <p>{s.content}</p>
        </section>
      ))}
      <h3>听后回顾</h3>
      <ol>
        {e.keyTakeaways.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <p className="v7-note">{e.reflectionQuestion}</p>
      {e.cases.map((c) => (
        <p key={c.name}>
          <a href={c.url} target="_blank" rel="noreferrer">
            {c.name} · {c.source} · {c.period} ↗
          </a>
          <br />
          {c.fact}
        </p>
      ))}
      <Terms phrases={e.mineableTerms} id={e.id} title={e.title} />
    </div>
  );
}
export default function Column() {
  const [open, set] = useState("");
  const { queue, episodes } = stories as Stories;
  return (
    <>
      <article className="panel">
        <strong>80/20 · 健康险研究生级概念播客</strong>
        <h2>精算机制故事</h2>
        <small>首发两期 · 每周一题 · 通勤听 / 阅读</small>
        {episodes.map((e) => (
          <div key={e.id} className="v7-ep">
            <button
              aria-expanded={open === e.id}
              onClick={() => set(open === e.id ? "" : e.id)}
            >
              <span>
                <strong>
                  EP0{e.episodeNo}　{e.title}
                </strong>
                <br />
                {e.subtitle}
                <br />
                <small>
                  {e.conceptTag} · 约 {e.durationEstMin} 分钟
                </small>
              </span>
              {open === e.id ? "−" : "＋"}
            </button>
            {open === e.id && <Story e={e} />}
          </div>
        ))}
        <details>
          <summary>五期选题 · 接下来听什么</summary>
          {queue.map((q) => (
            <p key={q.episodeNo}>
              <small>
                {q.status === "published" ? "已发布" : "预告"} · 0{q.episodeNo}
              </small>
              　{q.title}
            </p>
          ))}
        </details>
      </article>
      <h2>监管与行业动态</h2>
    </>
  );
}
