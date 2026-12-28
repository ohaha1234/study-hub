"use client";
import { useEffect, useRef, useState } from "react";
import { localBlob, put, removeFile } from "@/lib/storage/files";
import { usePlayer } from "../player";
import { report } from "../ui";

type Recognition = {
  lang: string;
  continuous: boolean;
  processLocally?: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: (event: {
    results: SpeechRecognitionResultList;
    resultIndex: number;
  }) => void;
  onerror: () => void;
};
function recognizer() {
  const w = window as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

let owner: symbol | undefined;
export default function Voice({
  id,
  sample,
  target,
  onText,
}: {
  id: string;
  sample?: string;
  target?: number;
  onText?: (text: string) => void;
}) {
  const player = usePlayer();
  const key = "voice:" + id;
  const [phase, setPhase] = useState<
    "idle" | "asking" | "recording" | "stopping"
  >("idle");
  const [clip, setClip] = useState<Blob>(),
    [saved, setSaved] = useState(false);
  const [elapsed, time] = useState(0),
    [error, warn] = useState("");
  const [canType, enable] = useState(false),
    [transcribe, toggle] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const token = useRef(Symbol());
  const recorder = useRef<MediaRecorder | null>(null),
    speech = useRef<Recognition | null>(null);
  const generation = useRef(0);
  function release() {
    const r = recorder.current;
    if (r && r.state !== "inactive") r.stop();
    r?.stream.getTracks().forEach((t) => t.stop());
    recorder.current = null;
    if (owner === token.current) owner = undefined;
  }
  function stop() {
    setPhase("stopping");
    release();
    speech.current?.stop();
  }
  useEffect(() => {
    const seq = ++generation.current;
    const R = recognizer();
    enable(!!R && "processLocally" in R.prototype);
    localBlob(key)
      .then((b) => {
        if (seq === generation.current) {
          setClip(b);
          setSaved(true);
        }
      })
      .catch(() => {});
    function leave() {
      ++generation.current;
      release();
      speech.current?.abort();
      speech.current = null;
      setPhase("idle");
    }
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [key]);
  useEffect(() => {
    if (phase !== "recording") return;
    const start = Date.now();
    const timer = setInterval(
      () => time(Math.floor((Date.now() - start) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    if (!clip || !audio.current) return;
    const url = URL.createObjectURL(clip);
    audio.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [clip]);

  function dictate(seq: number) {
    const R = recognizer();
    if (!transcribe || !R || !onText) return;
    try {
      const s = (speech.current = new R());
      s.lang = "en-US";
      s.continuous = true;
      s.processLocally = true;
      s.onresult = (e) => {
        if (generation.current !== seq) return;
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (e.results[i].isFinal) onText(e.results[i][0].transcript);
      };
      s.onerror = () => {
        if (generation.current === seq)
          warn("本机转写不可用，请检查英文语音包或手动输入。");
      };
      s.start();
    } catch {
      warn("本机转写未启动，可继续录音。");
    }
  }
  async function record() {
    if (owner) return warn("请先结束另一段录音。");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return warn(
        "当前环境不支持录音，请使用 HTTPS 或本机安全页面及新版浏览器。",
      );
    owner = token.current;
    const seq = ++generation.current;
    document
      .querySelectorAll<HTMLAudioElement>(".voice audio")
      .forEach((a) => a.pause());
    if (player.playing) player.toggle();
    window.speechSynthesis?.cancel();
    warn("");
    time(0);
    setPhase("asking");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (seq !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType = [
        "audio/mp4",
        "audio/webm;codecs=opus",
        "audio/webm",
      ].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = (recorder.current = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      ));
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onerror = () => {
        if (seq === generation.current) {
          warn("录音中断，请检查麦克风。");
          release();
          speech.current?.abort();
          setPhase("idle");
        }
      };
      r.onstop = () => {
        if (seq !== generation.current) return;
        if (recorder.current === r) {
          release();
          speech.current?.stop();
        }
        if (chunks.length) {
          setClip(new Blob(chunks, { type: r.mimeType || chunks[0].type }));
          setSaved(false);
        } else warn("没有录到声音，请重试。");
        setPhase("idle");
      };
      r.start();
      setPhase("recording");
      dictate(seq);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (seq !== generation.current) return;
      release();
      setPhase("idle");
      warn(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "麦克风权限被拒绝，请在网站设置中允许访问。"
          : "无法开始录音，请检查麦克风或更换浏览器。",
      );
    }
  }
  const busy = phase !== "idle";
  return (
    <div className="voice">
      <div className="tools">
        {sample && (
          <button
            disabled={busy}
            onClick={() => {
              audio.current?.pause();
              player.speak(sample);
            }}
          >
            A · 播放示范
          </button>
        )}
        <button
          className="chip"
          disabled={phase === "asking" || phase === "stopping"}
          onClick={phase === "recording" ? stop : record}
        >
          {phase === "asking"
            ? "等待授权…"
            : phase === "stopping"
              ? "处理中…"
              : busy
                ? "停止录音 · " + elapsed + "s"
                : clip
                  ? "重录"
                  : "开始录音"}
        </button>
        {clip && !busy && (
          <button
            onClick={() => {
              const a = audio.current!;
              a.currentTime = 0;
              a.play().catch(() => warn("无法回放，请重新录制。"));
            }}
          >
            {sample ? "B · " : ""}播放我的录音
          </button>
        )}
      </div>
      {onText &&
        (canType ? (
          <label>
            <input
              type="checkbox"
              checked={transcribe}
              disabled={busy}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            本机英文转写 · 追加到笔记
          </label>
        ) : (
          <small>浏览器未提供本机转写，可手动输入。</small>
        ))}
      {busy && target && elapsed >= target && (
        <small role="status">已达目标时长，可随时结束或继续说完</small>
      )}
      {clip && (
        <div hidden={busy}>
          <audio
            controls
            ref={audio}
            onPlay={(e) => {
              document
                .querySelectorAll<HTMLAudioElement>(".voice audio")
                .forEach((a) => {
                  if (a !== e.currentTarget) a.pause();
                });
              if (player.playing) player.toggle();
              window.speechSynthesis?.cancel();
            }}
          />
          <div className="tools">
            <button
              disabled={saved}
              onClick={async () => {
                try {
                  await put(key, clip);
                  setSaved(true);
                } catch (e) {
                  report(e);
                }
              }}
            >
              {saved ? "✓ 已存本机" : "保存到本机"}
            </button>
            <button
              onClick={async () => {
                try {
                  await removeFile(key);
                  setClip(undefined);
                  setSaved(false);
                  warn("");
                } catch (e) {
                  report(e);
                }
              }}
            >
              清除录音
            </button>
          </div>
        </div>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

export function Compare({ id, sample }: { id: string; sample: string }) {
  const [open, set] = useState(false);
  return (
    <details className="compare" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>跟读 A/B 对比</summary>
      {open && <Voice id={id} sample={sample} />}
    </details>
  );
}
