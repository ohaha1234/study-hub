import demo from "../../../data/demo.json";
import { add, empty, type Library } from "../learning/model";
import { backup } from "../learning/backup";
export const key = "study-hub:learning:1";
export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export function zone() {
  const saved = localStorage.getItem(key + ":zone");
  if (saved) return saved;
  const z = timezone();
  localStorage.setItem(key + ":zone", z);
  return z;
}
export function initial() {
  const d = empty();
  for (const w of demo.vocab) {
    const source = demo.podcasts.find((t) => w.source.includes(t.title))!;
    add(d, {
      id: w.word,
      word: w.word,
      sense: w.meaning,
      lang: "en",
      meaning: w.meaning,
      example: w.sentence,
      source: { id: source.id, title: w.source },
      phonetic: w.phonetic,
      version: 1,
    });
  }
  add(d, { ...d.contents[0] }, "listening");
  return d;
}
export function read(): Library {
  const raw = localStorage.getItem(key);
  if (!raw) return withNotes(initial());
  const file = JSON.parse(raw);
  if (file.schemaVersion !== 1 || !file.data?.cards)
    throw Error("无法读取学习库，已保留原数据");
  return withNotes(file.data);
}
function withNotes(db: Library) {
  if (!db.notes) {
    const previous = localStorage.getItem("study-hub:notes");
    if (previous) {
      const legacy = JSON.parse(previous);
      if (legacy.schemaVersion !== 1 || !Array.isArray(legacy.rows))
        throw Error("无法读取旧笔记");
      db.notes = legacy.rows;
    }
  }
  return db;
}
export function write(d: Library, expected: Library, restore = false) {
  if (JSON.stringify(read()) !== JSON.stringify(expected))
    throw Error("其他页面已更新进度，请重新载入");
  if (restore)
    localStorage.setItem(key + ":previous", JSON.stringify(backup(expected)));
  localStorage.setItem(key, JSON.stringify(backup(d)));
  window.dispatchEvent(new Event("refresh-data"));
}
