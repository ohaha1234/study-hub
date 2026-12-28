"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";
import { Play, Pause, Repeat1, X, SkipForward, AudioLines } from "lucide-react";
import Link from "next/link";
import type { Track } from "@/lib/models";
import { timeline, saved } from "./podcasts/timeline";
import { toast } from "./ui";
function useEngine() {
  const audio = useRef<HTMLAudioElement>(null);
  const state = useRef({
    track: undefined as Track | undefined,
    index: 0,
    playing: false,
    rate: 1,
    loop: false,
    token: 0,
    progress: 0,
  });
  const s = state.current;
  const [, render] = useState(0),
    update = () => render((n) => n + 1);
  const native = () => audio.current!;
  function remember() {
    if (!s.track || s.track.time) return;
    try {
      localStorage.setItem("study:last", s.track.id);
      localStorage.setItem("study:progress:" + s.track.id, String(s.progress));
    } catch {}
  }
  function stop() {
    remember();
    s.token++;
    s.playing = false;
    native().pause();
    window.speechSynthesis?.cancel();
    update();
  }
  function fail() {
    stop();
    toast("无法播放，请检查音频地址或系统语音设置");
  }
  const timings = useRef<{
    track: Track;
    duration: number;
    frame: ReturnType<typeof timeline>;
  } | null>(null);
  function frameFor(track: Track) {
    const duration = track.audio ? native().duration || 0 : 0;
    if (
      timings.current?.track !== track ||
      timings.current.duration !== duration
    )
      timings.current = { track, duration, frame: timeline(track, duration) };
    return timings.current.frame;
  }
  function advance() {
    const t = s.track;
    if (!t || !s.playing) return;
    if (!s.loop && s.index === t.lines.length - 1) {
      stop();
      s.index = 0;
      s.progress = 1;
      remember();
      return;
    }
    play(t, s.index + Number(!s.loop));
  }
  function play(t: Track, index = 0, fraction?: number) {
    stop();
    const token = s.token;
    if (s.track?.id !== t.id) s.loop = false;
    Object.assign(s, {
      track: t,
      index,
      playing: true,
      progress: fraction ?? frameFor(t).starts[index] / frameFor(t).seconds,
    });
    if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined")
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: "知屿",
      });
    if (t.audio) {
      const a = native();
      const start = () => {
        if (token !== s.token) return;
        const offsets = frameFor(t).starts;
        a.currentTime =
          fraction == null ? offsets[index] : fraction * a.duration;
        s.index = Math.max(
          0,
          offsets.findLastIndex((x) => x <= a.currentTime),
        );
        s.progress = a.currentTime / a.duration;
        remember();
        update();
        a.playbackRate = s.rate;
        a.play().catch(() => {
          if (token === s.token) fail();
        });
      };
      if (a.getAttribute("src") !== t.audio || a.error) {
        a.src = t.audio;
      }
      a.onloadedmetadata = null;
      if (a.readyState) start();
      else {
        a.onloadedmetadata = start;
        a.play().catch(() => {
          if (token === s.token) fail();
        });
      }
    } else {
      if (!window.speechSynthesis) return fail();
      const frame = frameFor(t);
      s.index = index =
        fraction == null ? index : frame.at(fraction * frame.seconds);
      s.progress = frame.starts[index] / frame.seconds;
      remember();
      const text = t.lines[index].text;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = t.lines[index].lang || t.lang;
      u.rate = s.rate;
      u.onend = () => {
        if (s.token === token) advance();
      };
      u.onerror = () => {
        if (s.token === token) fail();
      };
      speechSynthesis.speak(u);
    }
    update();
  }
  function toggle(t = s.track) {
    if (!t) return;
    if (s.track?.id !== t.id) {
      const f = saved(t.id);
      return play(t, 0, f >= 1 ? 0 : f);
    }
    if (s.playing) stop();
    else play(t, s.index, s.progress < 1 ? s.progress : 0);
  }
  function tick() {
    const a = native(),
      t = s.track;
    if (!t?.audio || !s.playing || !a.duration || a.ended) return;
    const offsets = frameFor(t).starts;
    if (s.loop && a.currentTime >= offsets[s.index + 1]) {
      a.currentTime = offsets[s.index];
      return;
    }
    s.index = frameFor(t).at(a.currentTime);
    const changed =
      Math.floor(s.progress * a.duration) !== Math.floor(a.currentTime);
    s.progress = a.currentTime / a.duration;
    if (changed) remember();
    update();
  }
  function speak(text: string, onHeard?: () => void) {
    stop();
    if (!window.speechSynthesis) return fail();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.onend = () => onHeard?.();
    u.onerror = () => {
      if (!s.playing) toast("请检查系统语音设置");
    };
    speechSynthesis.speak(u);
  }
  function next() {
    if (s.track) play(s.track, (s.index + 1) % s.track.lines.length);
  }
  useEffect(() => {
    window.addEventListener("pagehide", remember);
    return () => window.removeEventListener("pagehide", remember);
  }, []);
  useEffect(() => {
    if ("mediaSession" in navigator) {
      const m = navigator.mediaSession;
      m.setActionHandler("play", () => {
        if (!s.playing) toggle();
      });
      m.setActionHandler("pause", stop);
      m.setActionHandler("nexttrack", next);
      m.setActionHandler(
        "previoustrack",
        () => s.track && play(s.track, Math.max(0, s.index - 1)),
      );
    }
  }, []);
  return {
    ...s,
    audio,
    toggle,
    play,
    speak,
    advance,
    tick,
    next,
    fail,
    close: () => {
      stop();
      s.track = undefined;
    },
    seek: (t: Track, fraction: number) =>
      play(t, 0, Math.max(0, Math.min(0.99999, fraction))),
    repeat: (target?: Track) => {
      if (target && s.track?.id !== target.id) {
        toggle(target);
        s.loop = true;
        update();
        return;
      }
      s.loop = !s.loop;
      update();
    },
    speed: () => {
      s.rate = s.rate === 1.25 ? 0.75 : s.rate + 0.25;
      if (s.playing && s.track) {
        if (s.track.audio) native().playbackRate = s.rate;
        else play(s.track, s.index);
      }
      update();
    },
  };
}
const Context = createContext<ReturnType<typeof useEngine>>(null!);
export const usePlayer = () => useContext(Context);
export function Provider({ children }: { children: ReactNode }) {
  const p = useEngine(),
    t = p.track;
  return (
    <Context.Provider value={p}>
      {children}
      <audio
        ref={p.audio}
        onEnded={p.advance}
        onTimeUpdate={p.tick}
        onError={() => {
          if (t?.audio) p.fail();
        }}
      />
      {t && (
        <div className="mini">
          <AudioLines className="stamp" />
          <Link
            className="truncate flex-1"
            href={t.time ? "/briefings#" + t.id : "/listen/?id=" + t.id}
          >
            {t.title}
          </Link>
          <button onClick={p.speed}>
            {p.rate.toFixed(p.rate === 1 ? 1 : 2)}×
          </button>
          <button
            aria-label="单句循环"
            aria-pressed={p.loop}
            onClick={() => p.repeat()}
          >
            <Repeat1 />
          </button>
          <button
            aria-label={p.playing ? "暂停" : "播放"}
            onClick={() => p.toggle()}
          >
            {p.playing ? <Pause /> : <Play />}
          </button>
          <button aria-label="下一句" onClick={p.next}>
            <SkipForward />
          </button>
          <button aria-label="关闭播放" onClick={p.close}>
            <X />
          </button>
          <progress max={1} value={p.progress} />
        </div>
      )}
    </Context.Provider>
  );
}
export function Listen({ t }: { t: Track }) {
  const p = usePlayer(),
    active = p.track?.id === t.id && p.playing;
  return (
    <button className="play-button" onClick={() => p.toggle(t)}>
      {active ? <Pause /> : <Play fill="currentColor" />}
      {active ? "暂停" : "立即播放"}
    </button>
  );
}
