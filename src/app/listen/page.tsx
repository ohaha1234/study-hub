"use client";
import { useList, useQuery } from "../ui";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Repeat1, RotateCcw, RotateCw } from "lucide-react";
import { Learning, Text } from "../words";
import type { Track } from "@/lib/models";
import { Artwork, palette, PlayKey, usePlayback } from "../podcasts/cover";
import { clock } from "../podcasts/timeline";
export default function Page() {
  return (
    <Suspense fallback={<small>载入中…</small>}>
      <Lesson />
    </Suspense>
  );
}
function Lesson() {
  const id = useQuery("id"),
    t = useList<Track>("podcasts").find((x) => x.id === id);
  return t ? (
    <Listening key={id} t={t} />
  ) : (
    <Link href="/podcasts">返回播客</Link>
  );
}
function Listening({ t }: { t: Track }) {
  const { p, playing, current, position, seconds, length, progress } =
    usePlayback(t);
  const [zh, set] = useState(false),
    [drag, preview] = useState<number>();
  const chunk = Math.ceil(t.lines.length / t.chapters.length);
  const lyrics = useRef<HTMLDivElement>(null);
  const chapter = Math.floor(current / chunk);
  useEffect(() => {
    const el = lyrics.current,
      active = el?.children[current] as HTMLElement | undefined;
    if (el && active)
      el.scrollTo({
        top: active.offsetTop - 10,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    const tab = document.querySelector<HTMLElement>(
      ".chapters [aria-pressed=true]",
    );
    if (tab?.parentElement) tab.parentElement.scrollLeft = tab.offsetLeft - 8;
  }, [current, zh]);
  function skip(by: number) {
    p.seek(t, (position + by) / seconds);
  }
  const fraction = drag ?? progress;
  return (
    <div className={"listening " + palette(t)}>
      <header className="back">
        <Link href="/podcasts">
          <ArrowLeft />
          播客
        </Link>
        <small>
          {t.topic} · {t.link ? "Lex 主题改编" : "英语精听"}
        </small>
        {t.link && (
          <a href={t.link} target="_blank" rel="noreferrer">
            原节目 ↗
          </a>
        )}
      </header>
      <div className="deck">
        <div className="halo">
          <Artwork t={t} />
        </div>
        <h1>{t.title}</h1>
        <div className="chapters">
          {t.chapters.map((c, i) => (
            <button
              key={c}
              aria-label={c}
              aria-pressed={i === chapter}
              onClick={() => p.play(t, i * chunk)}
            >
              {t.link
                ? ["01", "02", "03"][i] +
                  " " +
                  (t.id === "lex-438"
                    ? ["视线盲区", "主动让行", "安全证据"]
                    : ["异常信号", "长期风险", "检验预测"])[i]
                : c}
            </button>
          ))}
        </div>
        <input
          type="range"
          aria-label="播放进度"
          aria-valuetext={clock(fraction * seconds)}
          min={0}
          max={1}
          step={0.001}
          value={fraction}
          style={{
            backgroundImage:
              "linear-gradient(to right,var(--accent) " +
              fraction * 100 +
              "%,var(--line) " +
              fraction * 100 +
              "%)",
          }}
          onChange={(e) => {
            const v = +e.target.value;
            if (e.target.matches(":active")) preview(v);
            else p.seek(t, v);
          }}
          onPointerUp={(e) => {
            preview(undefined);
            p.seek(t, +e.currentTarget.value);
          }}
          onPointerCancel={() => preview(undefined)}
          onKeyUp={() => {
            if (drag != null) {
              p.seek(t, drag);
              preview(undefined);
            }
          }}
        />
        <header className="times">
          <span>{clock(fraction * seconds)}</span>
          <span>
            {!t.audio
              ? "系统朗读 · 按句估时"
              : t.lines[0].start == null
                ? "按句长估算同步"
                : ""}
          </span>
          <span>{length}</span>
        </header>
        <div className="transport">
          <button aria-label="播放倍速" onClick={p.speed}>
            {p.rate === 1 ? "1.0" : p.rate}×
          </button>
          <button aria-label="后退 15 秒" onClick={() => skip(-15)}>
            <RotateCcw />
            <span>15</span>
          </button>
          <PlayKey t={t} playing={playing} />
          <button aria-label="前进 15 秒" onClick={() => skip(15)}>
            <RotateCw />
            <span>15</span>
          </button>
          <button
            aria-label="单句循环"
            aria-pressed={p.track?.id === t.id && p.loop}
            onClick={() => p.repeat(t)}
          >
            <Repeat1 />
          </button>
        </div>
      </div>
      <section className="script-pane">
        <Learning segmented source={t.title} book={t.id}>
          <header>
            <h2>逐句精听</h2>
            {t.lines[0].zh && (
              <button onClick={() => set(!zh)}>
                {zh ? "收起译文" : "显示译文"}
              </button>
            )}
          </header>
          <div ref={lyrics} className="lyrics">
            {t.lines.map((l, i) => (
              <div
                key={i}
                className={i === current ? "singing" : ""}
                onClick={() => p.play(t, i)}
              >
                <button aria-label={"播放第" + (i + 1) + "句"}>
                  {String(i + 1).padStart(2, "0")}
                </button>
                <div>
                  <Text text={l.text} />
                  {zh && <small className="block">{l.zh}</small>}
                </div>
              </div>
            ))}
          </div>
        </Learning>
      </section>
    </div>
  );
}
