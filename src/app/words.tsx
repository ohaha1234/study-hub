"use client";
import {
  useState,
  useMemo,
  memo,
  useEffect,
  createContext,
  useContext,
  ReactNode,
} from "react";
import type { Word } from "@/lib/models";
import { Modal, api, useList, toast, report } from "./ui";
import { usePlayer } from "./player";
import { Volume2 } from "lucide-react";
const dictionary: Record<string, [number, string, string]> = {
  delivery: [1, "/dɪˈlɪvəri/", "配送 · transport of goods"],
  vehicle: [1, "/ˈviːɪkəl/", "车辆 · a means of transport"],
  invisible: [1, "/ɪnˈvɪzəbəl/", "看不见的 · impossible to see"],
  sensors: [1, "/ˈsensərz/", "传感器 · devices that detect physical changes"],
  road: [0, "/roʊd/", "道路 · a route for vehicles"],
  morning: [0, "/ˈmɔːrnɪŋ/", "早晨 · the early part of the day"],
  at: [0, "/æt/", "在某个时间或地点 · indicating a time or place"],
  autonomous: [2, "/ɔːˈtɑːnəməs/", "自主的 · capable of acting independently"],
  neural: [2, "/ˈnʊrəl/", "神经的 · relating to nerves"],
  occlusion: [3, "/əˈkluːʒən/", "遮挡 · obstruction of a line of sight"],
  scrutiny: [2, "/ˈskruːtəni/", "仔细审查 · close examination"],
  morbidity: [3, "/mɔːrˈbɪdəti/", "发病情况 · occurrence of illness"],
  calibration: [
    3,
    "/ˌkælɪˈbreɪʃən/",
    "校准 · agreement between predictions and observations",
  ],
  anticipate: [1, "/ænˈtɪsɪpeɪt/", "预判 · expect in advance"],
  yield: [1, "/jiːld/", "让行 · give way"],
  swerve: [2, "/swɜːrv/", "突然转向 · change direction abruptly"],
  baseline: [2, "/ˈbeɪslaɪn/", "比较基准 · reference point"],
  accelerator: [1, "/əkˈseləreɪtər/", "油门 · pedal that increases speed"],
  cyclist: [1, "/ˈsaɪklɪst/", "骑车人 · bicycle rider"],
  longevity: [2, "/lɔːnˈdʒevəti/", "长寿 · long life"],
  claims: [1, "/kleɪmz/", "索赔 · requests for compensation"],
  unravel: [2, "/ʌnˈrævəl/", "瓦解 · fall apart"],
  algorithm: [1, "/ˈælɡərɪðəm/", "算法 · a procedure for solving a problem"],
  precision: [1, "/prɪˈsɪʒən/", "精度 · exactness"],
  pedestrian: [1, "/pəˈdestriən/", "行人 · person on foot"],
  glare: [2, "/ɡler/", "眩光 · dazzling light"],
  visibility: [1, "/ˌvɪzəˈbɪləti/", "能见度 · how far one can see"],
  crosswalk: [1, "/ˈkrɔːswɔːk/", "人行横道 · pedestrian crossing"],
  uneventful: [2, "/ˌʌnɪˈventfəl/", "平安无事的 · without incident"],
  encounter: [1, "/ɪnˈkaʊntər/", "相遇 · unexpected meeting"],
};
const common = new Set(
  "the of you a an this about through everyone anything something everything without understanding different important information question suddenly following behind across drivers themselves before actually similar delivery".split(
    " ",
  ),
);
export function difficulty(w: string) {
  return (
    dictionary[w]?.[0] ??
    (common.has(w)
      ? 0
      : w.length > 13
        ? 3
        : w.length > 10 || /(ity|osis|tion|metry|ance)$/.test(w)
          ? 2
          : w.length > 7
            ? 1
            : 0)
  );
}
type Picked = { word: string; sentence: string };
const C = createContext<{
  keyboard: boolean;
  level: number;
  known: Set<string>;
  pick: (p: Picked) => void;
}>(null!);
export function Learning({
  source,
  book = "",
  segmented = false,
  children,
}: {
  source: string;
  book?: string;
  segmented?: boolean;
  children: ReactNode;
}) {
  const [level, set] = useState(2),
    [picked, pick] = useState<Picked>(),
    rows = useList<Word>("vocab");
  useEffect(() => set(Number(localStorage.getItem("level") ?? 2)), []);
  // Focusable inline elements swallow native drag selection in Chromium.
  // Enable their tab stops only when navigating with the keyboard.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Tab") setKeyboard(true);
    };
    const pointer = () => setKeyboard(false);
    document.addEventListener("keydown", keys, true);
    document.addEventListener("pointerdown", pointer, true);
    return () => {
      document.removeEventListener("keydown", keys, true);
      document.removeEventListener("pointerdown", pointer, true);
    };
  }, []);
  const value = useMemo(
    () => ({
      level,
      keyboard,
      known: new Set(rows.filter((w) => w.known).map((w) => w.word)),
      pick,
    }),
    [level, rows, keyboard],
  );
  return (
    <C.Provider value={value}>
      {segmented ? (
        <div className="word-level" role="group" aria-label="标词难度">
          {["进阶", "高阶", "专业", "不标词"].map((label, i) => (
            <button
              key={label}
              aria-pressed={level === i + 1}
              onClick={() => {
                set(i + 1);
                localStorage.setItem("level", String(i + 1));
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <select
          aria-label="自动标生词"
          value={level}
          onChange={(e) => {
            set(+e.target.value);
            localStorage.setItem("level", e.target.value);
          }}
        >
          {[
            "进阶 · CET-6",
            "高阶 · 雅思 7.0",
            "专业 · C1+",
            "关闭自动标注",
          ].map((v, i) => (
            <option value={i + 1} key={v}>
              {v}
            </option>
          ))}
        </select>
      )}
      {children}
      {picked && (
        <Card
          {...picked}
          source={source}
          book={book}
          row={rows.findLast((w) => w.word === picked.word)}
          close={() => pick(undefined)}
        />
      )}
    </C.Provider>
  );
}
export function useLookup() {
  return useContext(C).pick;
}
type Mark = { id: string; start: number; quote: string; color: string };
export const Text = memo(function Text({
  text,
  base = 0,
  marks = [],
}: {
  text: string;
  base?: number;
  marks?: Mark[];
}) {
  let cursor = base;
  function paint(part: string) {
    const left = cursor,
      right = (cursor += part.length);
    const hits = marks.filter(
      (m) => m.start < right && m.start + m.quote.length > left,
    );
    if (!hits.length) return part;
    const points = [
      ...new Set([
        left,
        right,
        ...hits.flatMap((m) => [
          Math.max(left, m.start),
          Math.min(right, m.start + m.quote.length),
        ]),
      ]),
    ].sort((a, b) => a - b);
    return points.slice(1).map((end, i) => {
      const start = points[i],
        m = hits.find(
          (x) => x.start <= start && x.start + x.quote.length >= end,
        ),
        slice = part.slice(start - left, end - left);
      return m ? (
        <mark key={start} data-note={m.id} data-color={m.color}>
          {slice}
        </mark>
      ) : (
        slice
      );
    });
  }
  const { known, level, pick, keyboard } = useContext(C);
  return (
    <>
      {text.split(/(?<=[.!?。])(?=\s)/).map((sentence, i) => (
        <span key={i}>
          {sentence.split(/([a-zA-Z]+(?:['’-][a-zA-Z]+)*)/).map((part, k) => {
            const word = part.toLowerCase();
            return k % 2 ? (
              <span
                role="button"
                tabIndex={keyboard ? 0 : undefined}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.currentTarget.click();
                  }
                }}
                key={k}
                className={
                  "term " +
                  (!known.has(word) && difficulty(word) >= level
                    ? "marked"
                    : "")
                }
                onClick={(e) => {
                  if (
                    !window.getSelection()?.isCollapsed ||
                    (e.target as Element).closest("[data-note]")
                  )
                    return;
                  e.stopPropagation();
                  pick({ word, sentence });
                }}
              >
                {paint(part)}
              </span>
            ) : (
              paint(part)
            );
          })}
        </span>
      ))}
    </>
  );
});
function Card({
  word,
  sentence,
  row,
  source,
  book,
  close,
}: Picked & { row?: Word; source: string; book: string; close: () => void }) {
  const d = Object.hasOwn(dictionary, word) ? dictionary[word] : undefined,
    p = usePlayer();
  const [meaning, set] = useState(row?.meaning || d?.[2] || ""),
    [ipa, phon] = useState(row?.phonetic || d?.[1] || ""),
    [status, msg] = useState("查询中…");
  useEffect(() => {
    if (meaning) return;
    if (!navigator.onLine) {
      msg("离线词典暂无此词，可手动填写");
      return;
    }
    const c = new AbortController();
    fetch(
      "https://api.dictionaryapi.dev/api/v2/entries/en/" +
        encodeURIComponent(word),
      { signal: c.signal },
    )
      .then((r) => r.json())
      .then(([v]) => {
        const def = v.meanings[0].definitions[0].definition;
        set((old) => old || def);
        phon(
          v.phonetic ||
            v.phonetics.find((x: { text: string }) => x.text)?.text ||
            "",
        );
      })
      .catch(() => msg("暂未查到，可填写释义"));
    return () => c.abort();
  }, []);
  async function save(known: boolean) {
    try {
      await api(row ? "vocab/" + row.id : "vocab", row ? "PATCH" : "POST", {
        known,
        word,
        meaning,
        phonetic: ipa,
        sentence,
        source,
        book,
      });
      close();
      toast(known ? "已标记为认识" : "已加入复习曲线");
    } catch (e) {
      report(e);
    }
  }
  return (
    <Modal title="WORD / IN CONTEXT" close={close}>
      <div className="lexeme">
        <h1>{word}</h1>
        <small>{ipa}</small>
        <textarea
          aria-label="释义和笔记"
          placeholder={status}
          value={meaning}
          onChange={(e) => set(e.target.value)}
        />
        <blockquote>
          {sentence
            .split(/([a-zA-Z]+(?:['’-][a-zA-Z]+)*)/)
            .map((v, i) =>
              v.toLowerCase() === word ? <mark key={i}>{v}</mark> : v,
            )}
        </blockquote>
        <div className="flex gap-6">
          <button onClick={() => p.speak(word)}>
            <Volume2 />
            朗读单词
          </button>
          <button onClick={() => p.speak(sentence)}>
            <Volume2 />
            重听原句
          </button>
        </div>
        <button className="primary w-full" onClick={() => save(false)}>
          加入复习曲线
        </button>
        <button className="w-full" onClick={() => save(true)}>
          我认识
        </button>
      </div>
    </Modal>
  );
}
