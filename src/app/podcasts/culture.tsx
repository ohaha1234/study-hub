"use client";
import { useEffect, useState, useRef } from "react";
import { Volume2, Plus, Upload, Copy } from "lucide-react";
import Wishes from "../wishes";
import first from "../../../data/culture-packs.json";
import {
  collect,
  sceneContent,
  preflight,
  importBatch,
  undoBatch,
} from "@/lib/learning/culture";
import type { Content, Library } from "@/lib/learning/model";
import { read, write } from "@/lib/storage/learning";
import Voice, { Compare } from "./voice";
import { put, removeFile } from "@/lib/storage/files";
import { Modal, report, toast, useList } from "../ui";
import { usePlayer } from "../player";
import Photo from "../photo";

const episodes = [
  { ...first, point: "准备得太充分，反而听不进对方的话。" },
  ...first.episodes,
];
const draftKey = "study-hub:mines";
function save(c: Content, known = false) {
  const db = read();
  const photo = localStorage.getItem("study-hub:photo:" + c.id);
  write(collect(db, photo ? { ...c, photo } : c, known), db);
}
function Actions({ c, items }: { c: Content; items: Content[] }) {
  const current = items.find((x) => x.id === c.id);
  function choose(known: boolean) {
    try {
      save(c, known);
    } catch (e) {
      report(e);
    }
  }
  return (
    <header className="choices">
      <button
        className="primary"
        disabled={!!current && !current.known}
        onClick={() => choose(false)}
      >
        {current && !current.known ? "✓ 已加入复习" : "加入复习曲线"}
      </button>
      <button disabled={current?.known} onClick={() => choose(true)}>
        {current?.known ? "✓ 已秒懂" : "我已秒懂"}
      </button>
    </header>
  );
}

function video(title: string, query: string) {
  return (
    "https://www.youtube.com/results?search_query=" +
    encodeURIComponent(title.replace(" · ", " ") + " " + query)
  );
}
function SceneTools({ c, photo }: { c: Content; photo?: string }) {
  const player = usePlayer();
  const index = "study-hub:photo:" + c.id,
    key = "culture-photo:" + c.id;
  const [local, set] = useState<string>(),
    [revision, refresh] = useState(0),
    [busy, wait] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const current = local || photo;
  useEffect(() => {
    set(localStorage.getItem(index) || undefined);
  }, [index]);
  async function update(file: File | null) {
    if (busy) return;
    if (file && !file.type.startsWith("image/")) return toast("请选择图片文件");
    wait(true);
    try {
      if (file) {
        await put(key, await compress(file));
        localStorage.setItem(index, key);
      } else {
        await removeFile(key);
        localStorage.removeItem(index);
      }
      set(file ? key : undefined);
      refresh((v) => v + 1);
      const db = read(),
        next = structuredClone(db);
      const row = next.contents.find((x) => x.id === c.id);
      if (row) {
        if (file) row.photo = key;
        else delete row.photo;
        write(next, db);
      }
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  const lines = c.culture!.dialogue!;
  return (
    <>
      <div className="scene-links">
        <details>
          <summary>前后文微对白</summary>
          <div className="exchange">
            {lines.map(({ speaker, line }, i) => (
              <p key={i}>
                <small>{speaker}</small> {line}
              </p>
            ))}
            <button
              onClick={() => player.speak(lines.map((x) => x.line).join(" "))}
            >
              <Volume2 size={16} />
              整段朗读
            </button>
          </div>
        </details>
        <a
          target="_blank"
          rel="noreferrer"
          href={video(c.source.title, '"' + c.word + '"')}
        >
          找这幕画面 ↗
        </a>
      </div>
      <Photo key={revision} id={current} inline />
      <div className="tools shot-tools">
        <input
          hidden
          ref={input}
          type="file"
          accept="image/*"
          aria-label="选择本机剧照"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) update(f);
            e.target.value = "";
          }}
        />
        <button
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) update(file);
          }}
          onPaste={(e) => {
            const file = Array.from(e.clipboardData.files).find((f) =>
              f.type.startsWith("image/"),
            );
            if (file) {
              e.preventDefault();
              update(file);
            }
          }}
        >
          {busy ? "处理中…" : current ? "替换剧照" : "贴本机剧照"}{" "}
          <small>选图 / 拖入 / ⌘V</small>
        </button>
        {current && (
          <button disabled={busy} onClick={() => update(null)}>
            清除剧照
          </button>
        )}
      </div>
      <Compare id={c.id} sample={c.word} />
    </>
  );
}
function Challenge({ pack }: { pack: (typeof episodes)[number] }) {
  const [i, select] = useState(0);
  const card = pack.cards[i];
  return (
    <section className="panel challenge space-y-3">
      <div className="eyebrow">SUBTEXT · 即兴回应</div>
      <h2>30 秒语用接招</h2>
      <div className="tools">
        <button onClick={() => select((i + 1) % pack.cards.length)}>
          下一题 · {i + 1}/{pack.cards.length}
        </button>
        <button
          onClick={() =>
            select(
              (i + 1 + Math.floor(Math.random() * (pack.cards.length - 1))) %
                pack.cards.length,
            )
          }
        >
          随机抽题
        </button>
      </div>
      <p className="text-lg">{card.test}</p>
      <small>用英语接一句，再解释你的语气。回放后对照自评。</small>
      <Voice key={card.id} id={"challenge:" + card.id} target={30} />
      <details key={"answer:" + card.id}>
        <summary>揭示参考拆解</summary>
        <p>{card.key}</p>
      </details>
    </section>
  );
}
function Reflection({
  items,
  pack,
}: {
  items: Content[];
  pack: (typeof episodes)[number];
}) {
  const noteKey = "study-hub:note:" + pack.title;
  const [note, set] = useState("");
  const [target, choose] = useState(60);
  async function critique() {
    const promptText = [
      pack.title,
      ...pack.questions,
      "我的回答",
      note,
      "请按 C1→C2 标准点评英文口语。结合题目指出论证、搭配、语域和潜台词上最值得改的三处，逐句给出北美自然口语替代和理由，再给一道追问。仅凭文本不要推断发音或停顿。",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(promptText);
      toast("已复制题目和回答");
    } catch {
      prompt("复制以下内容", promptText);
    }
  }
  useEffect(() => set(localStorage.getItem(noteKey) || ""), []);
  return (
    <section className="panel essay space-y-4">
      <div className="eyebrow">AFTER THE SHOW</div>
      <h2>{target} 秒观后锐评</h2>
      {pack.questions.map((q, i) => (
        <p key={q}>
          {i + 1}. {q}
        </p>
      ))}
      <div className="tools">
        {[30, 60, 90].map((t) => (
          <button
            className="chip"
            key={t}
            aria-pressed={target === t}
            onClick={() => choose(t)}
          >
            {t} 秒
          </button>
        ))}
      </div>
      <Voice
        id={"essay:" + pack.title}
        target={target}
        onText={(text) => set((n) => (n + " " + text).trim())}
      />
      <textarea
        value={note}
        onChange={(e) => set(e.target.value)}
        placeholder="任选一题，用键盘听写或输入 1–3 句英文"
      />
      <button
        className="chip"
        onClick={() => {
          try {
            localStorage.setItem(noteKey, note);
            toast("已保存本集笔记");
          } catch (e) {
            report(e);
          }
        }}
      >
        保存本集笔记
      </button>
      <button
        className="action ml-2"
        disabled={!note.trim()}
        onClick={critique}
      >
        复制给 AI 点评
      </button>
      <h3>Register Shift · 同一个观点</h3>
      <p>{pack.point}</p>
      {pack.registers.map((r, i) => {
        const [before, after] = r.example.split(r.focus);
        const c = sceneContent(pack.title, {
          ...r,
          id: "register" + i,
          word: r.focus,
          meaning: r.label + " · " + r.tone,
          type: "语域对照",
          literal: pack === episodes[0] ? "过度准备可能妨碍倾听。" : pack.point,
          scene: "观后锐评 · 原创示例",
          test:
            pack !== episodes[0]
              ? r.example.replace(r.focus, "_____")
              : [
                  "I kind of missed the point.",
                  "A tight deadline may limit our ability to consult residents.",
                  "The new help desk quietly dispenses with the help.",
                ][i],
          key: pack === episodes[0] ? r.tone : r.focus + " · " + r.tone,
        });
        return (
          <div className="shift" key={r.label}>
            <small>{r.label}</small>
            <p>
              {before}
              <mark>{r.focus}</mark>
              {after}
            </p>
            <small>{r.tone}</small>
            <Compare id={c.id} sample={r.example} />
            <Actions c={c} items={items} />
          </div>
        );
      })}
    </section>
  );
}

function Batch({ items }: { items: Content[] }) {
  const [preview, set] = useState<{
    db: Library;
    plan: ReturnType<typeof preflight>;
  }>();
  const seq = useRef(0);
  const batch = items.findLast((x) => x.batch)?.batch;
  async function load(file?: File) {
    if (!file) return;
    const id = ++seq.current;
    set(undefined);
    try {
      if (!/\.(csv|json)$/i.test(file.name)) throw Error();
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      if (seq.current !== id) return;
      const db = read();
      set({ db, plan: preflight(raw, file.name, db) });
    } catch {
      toast("无法解析，请检查 UTF-8 编码、表头或 JSON 格式");
    }
  }
  const p = preview?.plan;
  return (
    <section className="panel space-y-3">
      <h2>Language Reactor</h2>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          load(e.dataTransfer.files[0]);
        }}
      >
        <Upload />
        选择或拖入 CSV / JSON
        <input
          type="file"
          accept=".csv,.json"
          className="sr-only"
          onChange={(e) => {
            load(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <small>
        UTF-8 ·
        至少提供表达和释义。按语言、词形和义项去重，忽略大小写与多余空格，保留重音。音频仅记录出处，复习使用系统朗读。
      </small>
      {preview && p && (
        <div className="space-y-3">
          <h3>导入预检</h3>
          <p>
            将新增 {p.fresh.length} 条 · 重复跳过 {p.duplicates.length} 条 ·
            格式异常 {p.bad.length} 条
          </p>
          <small>
            新增中缺音频 {p.missing} 条 · 多义词 {p.multiple.length} 个{" "}
            {p.multiple.join("、")}
          </small>
          {!!p.bad.length && <p>坏行（数据序号） {p.bad.join("、")}</p>}
          {!!p.duplicates.length && (
            <p>重复（数据序号） {p.duplicates.join("、")}</p>
          )}
          {p.fresh.slice(0, 3).map((x, i) => (
            <p key={i}>
              {x.word} · {x.meaning}
            </p>
          ))}
          <header>
            <button onClick={() => set(undefined)}>取消</button>
            <button
              className="primary"
              disabled={!p.fresh.length}
              onClick={() => {
                try {
                  write(importBatch(preview.db, p), preview.db);
                  set(undefined);
                  toast("已导入 " + p.fresh.length + " 条");
                } catch (e) {
                  report(e);
                }
              }}
            >
              确认导入
            </button>
          </header>
        </div>
      )}
      {batch && !preview && (
        <button
          className="action"
          onClick={() => {
            try {
              const db = read();
              if (db.contents.findLast((x) => x.batch)?.batch !== batch)
                throw Error("批次已变更，请刷新");
              if (
                confirm(
                  "撤销本批新增的 " +
                    db.contents.filter((x) => x.batch === batch).length +
                    " 条及其复习记录？",
                )
              ) {
                write(undoBatch(db), db);
                toast("已撤销");
              }
            } catch (e) {
              report(e);
            }
          }}
        >
          撤销最近一次导入
        </button>
      )}
    </section>
  );
}

async function compress(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("压缩失败"))),
      "image/jpeg",
      0.78,
    ),
  );
}
function drafts(): Content[] {
  return JSON.parse(localStorage.getItem(draftKey) || "[]");
}
async function copy(cards: Content[]) {
  const text =
    "请逐条核对出处，区分原话和推断。按 C1→C2 拆解字面义、北美文化背景、潜台词和语域，回答我的困惑。各给一个跨场景例句和另一道未见情境自测题，答案单列。\n" +
    cards
      .map((c) =>
        JSON.stringify({ 作品: c.source.title, 表达: c.word, 困惑: c.example }),
      )
      .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    toast("提示词已复制");
  } catch {
    prompt("复制以下提示词", text);
  }
}
function MineCard({ c, items }: { c: Content; items: Content[] }) {
  return (
    <div className="panel space-y-2">
      <small>{c.source.title}</small>
      <h3>{c.word}</h3>
      <p>{c.example}</p>
      {c.photo && <Photo id={c.photo} />}
      <Actions c={c} items={items} />
      <button className="action" onClick={() => copy([c])}>
        <Copy />
        复制给 Antigravity / Codex 拆解
      </button>
    </div>
  );
}
function Mine({
  items,
  onSave,
}: {
  items: Content[];
  onSave: (c: Content) => void;
}) {
  const [busy, set] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (key: string) => String(f.get(key) || "").trim();
        if (!get("word")) return;
        set(true);
        try {
          const id = crypto.randomUUID(),
            file = f.get("photo") as File;
          const photo = file?.size ? "mine:" + id : undefined;
          if (photo) await put(photo, await compress(file));
          const c: Content = {
            id,
            photo,
            mined: true,
            word: get("word"),
            source: { id, title: get("title") || "随手采矿" },
            example: get("question"),
            meaning: get("answer") || "待拆解 · 对照原场景口述，无法判断请跳过",
            sense: get("answer") || get("question") || get("word"),
            lang: "en",
            phonetic: "",
            version: 1,
          };
          localStorage.setItem(draftKey, JSON.stringify([c, ...drafts()]));
          onSave(c);
        } catch (e) {
          report(e);
        } finally {
          set(false);
        }
      }}
    >
      <textarea
        required
        autoFocus
        name="word"
        placeholder="粘贴台词，或用键盘麦克风听写"
      />
      <input name="title" list="shows" placeholder="作品名（可选）" />
      <datalist id="shows">
        {[
          ...new Set([
            "The Rehearsal",
            "Succession",
            "Lex Fridman",
            ...items.map((c) => c.source.title),
          ]),
        ].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </datalist>
      <input name="question" placeholder="哪里没听懂？" />
      <input name="answer" placeholder="我的理解（可选，复习时揭示）" />
      <label className="block">
        <small>附一张截图 · 压缩后仅存本机</small>
        <input name="photo" type="file" accept="image/*" />
      </label>
      <button className="primary w-full" disabled={busy}>
        {busy ? "保存中…" : "保存并选择下一步"}
      </button>
    </form>
  );
}
export default function Culture({ mining }: { mining: boolean }) {
  const [episode, switchTo] = useState(0);
  const pack = episodes[episode],
    scenes = pack.cards.map((c) => sceneContent(pack.title, c));
  const items = useList<Content>("vocab"),
    player = usePlayer();
  const [open, show] = useState(false),
    [saved, set] = useState<Content>(),
    [list, update] = useState<Content[]>([]);
  useEffect(() => update(drafts()), [mining]);
  return (
    <div className="culture space-y-4">
      <header>
        <span className="eyebrow">03 / 英语与文化精听</span>
        <button
          className="mine"
          onClick={() => {
            set(undefined);
            show(true);
          }}
        >
          <Plus />
          随手采矿
        </button>
      </header>
      {open && (
        <Modal
          title={saved ? "已存入随手采矿" : "＋ 随手采矿"}
          close={() => show(false)}
        >
          {saved ? (
            <MineCard c={saved} items={items} />
          ) : (
            <Mine
              items={list}
              onSave={(c) => {
                set(c);
                update(drafts());
              }}
            />
          )}
        </Modal>
      )}
      {mining ? (
        <>
          <Batch items={items} />
          <header>
            <h2>随手采矿 · {list.length}</h2>
            {!!list.length && (
              <button onClick={() => copy(list)}>复制全部拆解提示词</button>
            )}
          </header>
          {list.map((c) => (
            <MineCard key={c.id} c={c} items={items} />
          ))}
        </>
      ) : (
        <>
          <div className="episode-tabs">
            {episodes.map((ep, i) => (
              <button
                key={ep.title}
                aria-pressed={episode === i}
                onClick={() => switchTo(i)}
              >
                {ep.title.slice(-6)}
              </button>
            ))}
          </div>
          <div className="showtitle">
            <div>
              <h1>The Rehearsal</h1>
              <p>
                {pack.title.slice(-6)} · {pack.episode}
              </p>
              <small>文化潜台词伴看包　/　{scenes.length} 张</small>
            </div>
            <Wishes />
          </div>
          <div className="tools episode-tools">
            <a
              href="https://www.youtube.com/watch?v=2fjPFt8cpic"
              target="_blank"
              rel="noreferrer"
            >
              ▶ HBO 第一季预告
            </a>
            <a
              href={video(pack.title, pack.episode + " HBO")}
              target="_blank"
              rel="noreferrer"
            >
              找本集片段 ↗
            </a>
            <a href="#speaking">开口练习 ↓</a>
          </div>
          <small>
            对白及旁白为节选，省略处以 … 标注。解读和迁移练习为原创。
          </small>
          {scenes.map((c, i) => (
            <article className="panel scene" key={c.id}>
              <header>
                <small>
                  {String(i + 1).padStart(2, "0")}　{pack.title}
                </small>
                <b>{c.culture!.type}</b>
              </header>
              <header>
                <h2>{c.word}</h2>
                <button
                  aria-label={"朗读 " + c.word}
                  onClick={() => player.speak(c.word)}
                >
                  <Volume2 />
                </button>
              </header>
              <small>{c.culture!.scene}</small>
              <h4>字面意思</h4>
              <p>{c.culture!.literal}</p>
              <h4>文化梗与潜台词</h4>
              <p>{c.meaning}</p>
              <div className="transfer">
                <h4>换场景怎么用</h4>
                <dl>
                  <dt>套用句式</dt>
                  <dd lang="en">{c.culture!.pattern}</dd>
                  <dt>适用场景</dt>
                  <dd>{c.culture!.usageScene}</dd>
                  <dt>迁移例句</dt>
                  <dd>
                    <div className="spoken">
                      <span lang="en">{c.example}</span>
                      <button
                        aria-label="朗读迁移例句"
                        onClick={() => player.speak(c.example)}
                      >
                        <Volume2 size={18} />
                      </button>
                    </div>
                    <small>{c.culture!.exampleZh}</small>
                  </dd>
                  <dt>避坑提醒</dt>
                  <dd>{c.culture!.pitfall}</dd>
                </dl>
              </div>
              <SceneTools
                c={c}
                photo={items.find((x) => x.id === c.id)?.photo}
              />
              <Actions c={c} items={items} />
            </article>
          ))}
          <details>
            <summary>对白与影评出处 · 解析及迁移例句为原创</summary>
            {pack.sources.map(([label, url]) => (
              <a
                className="block py-3"
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                {label} ↗
              </a>
            ))}
          </details>
          <div id="speaking" key={pack.title} className="space-y-4">
            <Reflection pack={pack} items={items} />
            <Challenge pack={pack} />
          </div>
        </>
      )}
    </div>
  );
}
