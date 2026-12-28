"use client";
import { useState, useEffect, useMemo } from "react";
import { Pause, Play } from "lucide-react";
import { usePlayer } from "../player";
import type { Track } from "@/lib/models";
import { timeline, saved, clock } from "./timeline";
export function palette(t: Track) {
  return t.id === "lex-438"
    ? "dawn"
    : t.id === "lex-189"
      ? "dusk"
      : ["dawn", "dusk", "grove", "rose"][parseInt(t.id.slice(0, 2), 16) % 4] ||
        "rose";
}
export function Artwork({ t }: { t: Track }) {
  const label =
    t.id === "lex-438"
      ? "Motion"
      : t.id === "lex-189"
        ? "Vital"
        : t.title.slice(0, 9);
  return (
    <div aria-hidden className={"record " + palette(t)}>
      <svg viewBox="0 0 200 200" fill="none">
        <circle cx="152" cy="92" r="31" fill="#ffdfa4" opacity=".94" />
        {Array.from({ length: 25 }, (_, i) => (
          <path
            key={i}
            d={
              palette(t) === "dusk"
                ? "M-10 " +
                  (160 + i * 3) +
                  " Q42 " +
                  (18 + i * 6) +
                  " 100 " +
                  (125 + i * 3) +
                  " T220 " +
                  (56 + i * 6)
                : "M-10 " +
                  (86 + i * 3) +
                  " C65 " +
                  (80 + i * 5) +
                  " 64 " +
                  (195 + i * 3) +
                  " 215 " +
                  (73 + i * 4)
            }
            stroke="#fff5de"
            opacity={0.85 - i * 0.019}
            strokeWidth={1}
          />
        ))}
      </svg>
      <span>{t.link ? "LEX • " + t.id.split("-")[1] : "YING STUDIO"}</span>
      <b>{label}</b>
      <i>CONTEXT　/　AUDIO</i>
    </div>
  );
}
export function usePlayback(t: Track) {
  const p = usePlayer(),
    active = p.track?.id === t.id;
  const [duration, set] = useState(0);
  useEffect(() => {
    set(0);
    if (!t.audio) return;
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => {
      if (Number.isFinite(a.duration)) set(a.duration);
    };
    a.src = t.audio;
    return () => {
      a.onloadedmetadata = null;
      a.removeAttribute("src");
      a.load();
    };
  }, [t.audio]);
  const frame = useMemo(() => timeline(t, duration), [t, duration]);
  const progress = active ? p.progress : saved(t.id);
  const position = progress * frame.seconds;
  return {
    ...frame,
    p,
    progress,
    position,
    current: active ? p.index : frame.at(position),
    playing: active && p.playing,
    length: (duration ? "" : "约 ") + clock(frame.seconds),
    estimated: !duration,
  };
}
export function PlayKey({
  t,
  playing,
  caption,
}: {
  t: Track;
  playing: boolean;
  caption?: string;
}) {
  const p = usePlayer(),
    Icon = playing ? Pause : Play;
  return (
    <button
      className={caption ? "stream-pill" : "play-key"}
      aria-label={(playing ? "暂停" : "播放") + t.title}
      onClick={() => p.toggle(t)}
    >
      <Icon fill="currentColor" />
      {caption}
    </button>
  );
}
