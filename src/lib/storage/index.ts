import demo from "../../../data/demo.json";
import { parseBook } from "../epub";
import { http, script } from "../news";
import { bytes, put, fingerprint, media } from "./files";
import { read, write } from "./learning";
import { add } from "../learning/model";
import type { Article, Track, Book, Tables } from "../models";
type Key = Exclude<keyof Tables, "vocab">;
const seed = { ...demo, wishes: [], notes: [], feedback: [], briefings: [] };
function list<K extends Key>(key: K): Tables[K][] {
  if (key === "wishes" || key === "notes")
    return (read()[key as "notes" | "wishes"] ?? []) as Tables[K][];
  const raw = localStorage.getItem("study-hub:" + key);
  if (!raw) return [...seed[key]] as Tables[K][];
  const v = JSON.parse(raw);
  if (v.schemaVersion !== 1 || !Array.isArray(v.rows))
    throw Error("本地数据版本不兼容");
  return v.rows;
}
async function podcast(f: FormData, uid: string): Promise<Track> {
  const get = (key: string) => String(f.get(key) || "").trim();
  const title = get("title"),
    topic = get("topic"),
    file = f.get("file");
  let audio = http(get("audio"));
  const raw = get("text");
  const timed = /^\[?\d+:\d+/.test(raw);
  const lines = (
    timed
      ? raw.split(/\n/)
      : Array.from(
          new Intl.Segmenter("en", { granularity: "sentence" }).segment(raw),
          (x) => x.segment,
        )
  )
    .map((s) => {
      const m = s.match(/^\[?(\d+):(\d+(?:\.\d+)?)\]?\s+/);
      return {
        text: s.slice(m?.[0].length || 0).trim(),
        start: m ? Number(m[1]) * 60 + Number(m[2]) : undefined,
      };
    })
    .filter((l) => l.text);
  if (!title || !lines.length) throw Error("请填写标题和文稿");
  if (
    timed &&
    lines.some(
      (l, i) => l.start == null || (i > 0 && l.start <= lines[i - 1].start!),
    )
  )
    throw Error("请按时间递增标记每句");
  if (file instanceof File && file.size) {
    if (file.size > 250 * 1024 ** 2 || !/[.](mp3|m4a)$/i.test(file.name))
      throw Error("请选择 250 MB 内的 MP3 或 M4A");
    await put(uid, file);
    audio = "local";
  }
  return {
    id: uid,
    title,
    topic,
    audio,
    lines,
    lang: "en-US",
    chapters: ["精听全文"],
  };
}
let sampleHash: string | undefined;
async function book(f: FormData): Promise<Book | null> {
  const file = f.get("file") as File;
  if (!file.size || !/[.](epub|pdf)$/i.test(file.name))
    throw Error("请选择 EPUB 或 PDF");
  const buf = await file.arrayBuffer(),
    id = await fingerprint(buf);
  if (
    list("books").some((x) => x.id === id) ||
    id === (sampleHash ??= await fingerprint(await bytes("signals")))
  )
    return null;
  const pdf = /\.pdf$/i.test(file.name);
  if (pdf && !new TextDecoder().decode(buf.slice(0, 1024)).includes("%PDF-"))
    throw Error("PDF 格式无效");
  const info = pdf ? null : await parseBook(buf, true);
  await put(id, file);
  const cover =
    !!info?.cover &&
    (await put("cover:" + id, info.cover).then(
      () => true,
      () => false,
    ));
  return {
    id,
    filename: file.name,
    cover,
    title: info?.title || file.name.replace(/\.\w+$/, ""),
    author: info?.author || "",
    topic: String(f.get("topic") || ""),
    format: pdf ? "pdf" : "epub",
    status: "想读",
    chapter: 0,
    ratio: 0,
    progress: 0,
  };
}
async function request(url: string, method: string, value: unknown) {
  const [name, id, part] = url.split("/"),
    key = name as Key;
  const p = value as Record<string, string>;
  if (name === "vocab") {
    const old = read();
    if (method === "GET") return old.contents;
    const d = structuredClone(old),
      prev =
        d.contents.find((c) => c.id === id) ||
        d.contents.find((c) => c.word === p.word && c.meaning === p.meaning);
    if (!p.known && !p.meaning.trim()) throw Error("请先填写释义");
    if (prev && prev.meaning === p.meaning) prev.known = Boolean(p.known);
    else {
      const cid = crypto.randomUUID();
      add(d, {
        id: cid,
        word: p.word,
        example: p.sentence,
        lang: "en",
        sense: p.meaning || p.word,
        meaning: p.meaning,
        source: { id: p.book || cid, title: p.source },
        version: (prev?.version || 0) + 1,
        phonetic: p.phonetic,
        known: Boolean(p.known),
      });
    }
    write(d, old);
    return;
  }
  if (method === "GET") {
    if (part === "content") return (await parseBook(await bytes(id))).chapters;
    if (key === "podcasts")
      return Promise.all(
        list("podcasts").map(async (t) =>
          t.audio === "local" ? { ...t, audio: await media(t.id) } : t,
        ),
      );
    const rows = list(key);
    if (!id) return rows;
    const row = rows.find((x) => x.id === id);
    if (!row) throw Error("未找到本地记录");
    return row;
  }
  const uid = crypto.randomUUID(),
    time = new Date().toISOString();
  let row: unknown = { ...p, id: uid, time, status: "待处理" };
  if (method === "POST") {
    if (key === "wishes") row = { ...p, id: uid, time, status: "待准备" };
    if (key === "books") {
      row = await book(value as FormData);
      if (!row) return null;
    }
    if (key === "podcasts") row = await podcast(value as FormData, uid);
    if (key === "briefings") {
      const { ids } = value as { ids: string[] };
      const selected = list("articles").filter((a) => ids.includes(a.id));
      if (!selected.length) throw Error("请重新选择资讯");
      row = script(selected, p.lang);
    }
    if (key === "articles") {
      const url = http(p.url),
        source = url ? new URL(url).hostname : "手动添加";
      if (!url && !p.title.trim()) throw Error("请填写标题或链接");
      row = {
        ...p,
        id: uid,
        title: p.title || source,
        source,
        url,
        minutes: 1,
      } as Article;
    }
  }
  const rows = list(key);
  const updated =
    method === "POST"
      ? [row, ...rows]
      : method === "DELETE"
        ? rows.filter((x) => x.id !== id)
        : rows.map((x) =>
            x.id === id ? { ...x, ...p, updated: Date.now() } : x,
          );
  if (key === "notes" || key === "wishes") {
    const db = read();
    write({ ...db, [key]: updated }, db);
    return row;
  }
  localStorage.setItem(
    "study-hub:" + key,
    JSON.stringify({ schemaVersion: 1, rows: updated }),
  );
  if (!p || !("chapter" in p)) window.dispatchEvent(new Event("refresh-data"));
  return row;
}
export async function api<T>(
  url: string,
  method = "GET",
  value?: unknown,
): Promise<T> {
  return (await request(url, method, value)) as T;
}
