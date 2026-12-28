"use client";
import { useQuery } from "../ui";
import { bytes, base } from "@/lib/storage/files";
import { Suspense } from "react";
import Link from "next/link";
import { useEffect, useState, useRef, useLayoutEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  List,
  NotebookPen,
  MessageCirclePlus,
} from "lucide-react";
import { api, report, Modal, useList, Form } from "../ui";
import type { Book, Chapter, Note } from "@/lib/models";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Learning, Text, useLookup } from "../words";
function PdfPage({ doc, index }: { doc: PDFDocumentProxy; index: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true,
      cancel = () => {};
    doc
      .getPage(index + 1)
      .then((page) => {
        if (!active) return;
        const c = canvas.current!,
          base = page.getViewport({ scale: 1 }),
          viewport = page.getViewport({
            scale: Math.min(1800 / base.width, 3000 / base.height),
          });
        c.width = viewport.width;
        c.height = viewport.height;
        const job = page.render({
          canvasContext: c.getContext("2d")!,
          viewport,
        });
        cancel = () => job.cancel();
        return job.promise;
      })
      .catch((e) => {
        if (active) report(e);
      });
    return () => {
      active = false;
      cancel();
    };
  }, [doc, index]);
  return <canvas className="w-full" ref={canvas} />;
}
import { colors } from "@/lib/learning/model";
import { copyText } from "../wishes";
export default function Page() {
  return (
    <Suspense fallback={<small>载入中…</small>}>
      <Reader />
    </Suspense>
  );
}
function Reader() {
  const id = useQuery("id"),
    url = "books/" + id;
  const [b, set] = useState<Book>(),
    [chapters, load] = useState<Chapter[]>([]),
    [pdf, show] = useState<PDFDocumentProxy>(),
    [error, fail] = useState("");
  const [index, go] = useState(0),
    [theme, change] = useState("light"),
    [size, resize] = useState(20),
    [drawer, open] = useState(""),
    [flow, reflow] = useState(false),
    [hidden, hide] = useState(false),
    [margin, inset] = useState(1),
    [revision, refreshPosition] = useState(0),
    [preview, seek] = useState<number>(),
    [pdfText, fill] = useState(""),
    [target, focusNote] = useState(""),
    [height, space] = useState(1.8);
  const pane = useRef<HTMLDivElement>(null),
    ratio = useRef(0),
    [offset, move] = useState(0);
  const total = pdf?.numPages || chapters.length,
    chapter = chapters[index],
    page = pdf ? "第 " + (index + 1) + " 页" : chapter?.name;
  useEffect(() => {
    if (!id) return;
    fail("");
    let alive = true,
      dispose = () => {};
    async function start() {
      const book = await api<Book>(url);
      if (!alive) return;
      let count = 0;
      if (book.format === "epub") {
        const list = await api<Chapter[]>(url + "/content");
        load(list);
        count = list.length;
      } else {
        const engine = await import("pdfjs-dist/legacy/build/pdf.mjs");
        engine.GlobalWorkerOptions.workerSrc = base + "/pdf.worker.mjs";
        if (!alive) return;
        const task = engine.getDocument({
          data: await bytes(id),
          cMapUrl: base + "/pdf/cmaps/",
          cMapPacked: true,
          standardFontDataUrl: base + "/pdf/standard_fonts/",
          isEvalSupported: false,
        });
        dispose = () => {
          void task.destroy();
        };
        const doc = await task.promise;
        show(doc);
        count = doc.numPages;
      }
      if (!alive) return;
      ratio.current = book.ratio;
      move(book.ratio);
      go(Math.min(book.chapter, count - 1));
      set(book);
      inset(Number(localStorage.getItem("reading-margin") ?? 1));
      reflow(localStorage.getItem("pdf-flow") === "true");
      space(Number(localStorage.getItem("spacing")) || 1.8);
      change(localStorage.getItem("theme") || "light");
      resize(Number(localStorage.getItem("size")) || 20);
      if (book.status === "想读")
        api(url, "PATCH", { status: "在读" }).catch(report);
    }
    start().catch(() => fail("暂时无法打开，请检查文件是否完整、未加密。"));
    return () => {
      alive = false;
      dispose();
    };
  }, [url]);
  useLayoutEffect(() => {
    if (!b || !total) return;
    const el = pane.current!;
    function restore() {
      el.scrollTop =
        ratio.current * Math.max(0, el.scrollHeight - el.clientHeight);
    }
    restore();
    // PDF canvas dimensions and extracted text arrive after the page switch.
    const observer = new ResizeObserver(restore);
    observer.observe(el.querySelector("article")!);
    let position = ratio.current;
    let timer: number,
      dirty = true;
    function save() {
      if (!dirty) return;
      dirty = false;
      api(url, "PATCH", {
        chapter: index,
        ratio: position,
        progress: (index + position) / total,
      }).catch((e) => {
        dirty = true;
        report(e);
      });
    }
    function scroll() {
      const max = el.scrollHeight - el.clientHeight;
      ratio.current =
        max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : ratio.current;
      position = ratio.current;
      move(position);
      dirty = true;
      clearTimeout(timer);
      timer = window.setTimeout(save, 450);
    }
    timer = window.setTimeout(save, 150);
    el.addEventListener("scroll", scroll);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", save);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", scroll);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", save);
      clearTimeout(timer);
      save();
    };
  }, [b, index, total, pdf, url, revision]);
  const notes = useList<Note>("notes").filter((n) => n.book === id);
  useEffect(() => {
    if (!pdf || !flow) return;
    let live = true;
    pdf
      .getPage(index + 1)
      .then((p) => p.getTextContent())
      .then((c) => {
        if (live)
          fill(
            c.items
              .map((x) => ("str" in x ? x.str : ""))
              .join(" ")
              .trim() || "本页没有可提取文字，请切回原页。",
          );
      })
      .catch(report);
    return () => {
      live = false;
    };
  }, [pdf, index, flow]);
  useEffect(() => {
    if (!target) return;
    const mark = Array.from(
      pane.current?.querySelectorAll<HTMLElement>("mark") ?? [],
    ).find((x) => x.dataset.note === target);
    if (mark) {
      mark.scrollIntoView({ block: "center" });
      focusNote("");
    }
  }, [target, index, pdfText, flow, notes]);
  function jump(i: number, r = 0, note?: Note) {
    if (i !== index) fill("");
    if (note?.quote && pdf) {
      reflow(true);
      localStorage.setItem("pdf-flow", "true");
    }
    focusNote(note?.id && note.quote ? note.id : "");
    ratio.current = r;
    move(r);
    go(i);
    open("");
    seek(undefined);
    if (i === index) refreshPosition((x) => x + 1);
  }
  if (!b)
    return (
      <div>
        {error || "正在排版…"}
        {error && <button onClick={() => location.reload()}>重试</button>}{" "}
        <Link href="/books">返回书库</Link>
      </div>
    );
  const source = b.title + " · " + page;
  const value = preview ?? (index + offset) / total;
  const locationAt = (v: number) =>
    Math.max(0, Math.min(total - 1, Math.floor(v * total)));
  const at = preview === undefined ? index : locationAt(value);
  const units =
    chapters[at]?.paragraphs.join(" ").match(/[a-zA-Z0-9’'-]+|[\u3400-\u9fff]/g)
      ?.length || 0;
  const remaining = Math.ceil(
    pdf
      ? total * (1 - value) * 1.5
      : (units * Math.max(0, 1 - (value * total - at))) / 210,
  );
  function commit(v: number) {
    const i = locationAt(v);
    jump(i, v * total - i);
  }
  return (
    <div className={"reader " + theme + (hidden ? " quiet" : "")}>
      <header inert={hidden}>
        <Link href="/books/" aria-label="书库">
          <ChevronLeft />
        </Link>
        <strong className="truncate flex-1">{b.title}</strong>
        <button
          aria-label="提意见"
          onClick={() => window.dispatchEvent(new Event("reader-feedback"))}
        >
          <MessageCirclePlus />
        </button>
        <button onClick={() => open("toc")}>
          <List />
          目录
        </button>
        <button onClick={() => open("note")}>
          <NotebookPen />
          笔记
        </button>
      </header>
      <Learning source={source} book={id}>
        <div
          className="paper"
          ref={pane}
          onClick={(e) => {
            if (
              (e.target as Element).closest(
                "button,a,mark,dialog,input,textarea,select",
              ) ||
              !window.getSelection()?.isCollapsed
            )
              return;
            hide(!hidden);
          }}
        >
          <article
            style={{
              fontSize: size,
              lineHeight: height,
              maxWidth: [930, 760, 610][margin],
              paddingInline: [14, 26, 42][margin],
            }}
          >
            {!pdf && (
              <>
                <small>CHAPTER　{String(index + 1).padStart(2, "0")}</small>
                <h2>{chapter.name}</h2>
              </>
            )}
            {pdf && !flow && <PdfPage doc={pdf} index={index} />}
            <Annotations
              key={index + ":" + flow}
              paragraphs={pdf ? (flow ? [pdfText] : []) : chapter.paragraphs}
              book={b}
              index={index}
              source={source}
              notes={notes}
              drawer={drawer === "note"}
              close={() => open("")}
              jump={(n) =>
                jump(
                  n.chapter ??
                    (pdf
                      ? Math.max(
                          0,
                          Number(n.source.match(/第 (\d+) 页$/)?.[1] || 1) - 1,
                        )
                      : Math.max(
                          0,
                          chapters.findIndex(
                            (c) => n.source === b.title + " · " + c.name,
                          ),
                        )),
                  0,
                  n,
                )
              }
            />
          </article>
        </div>
        <footer inert={hidden}>
          <small className="block truncate text-center">
            {pdf
              ? "第 " + (at + 1) + "/" + total + " 页 · "
              : chapters[at].name + " · 本章"}
            约剩 {remaining} 分钟 · 全书 {Math.round(value * 100)}%
          </small>
          <input
            aria-label="阅读进度"
            type="range"
            min={0}
            max={1}
            step={0.0001}
            value={value}
            onPointerDown={(e) =>
              e.currentTarget.setPointerCapture(e.pointerId)
            }
            onChange={(e) => seek(+e.target.value)}
            onPointerUp={(e) => commit(+e.currentTarget.value)}
            onPointerCancel={() => seek(undefined)}
            onKeyUp={(e) => commit(+e.currentTarget.value)}
            onBlur={() => {
              if (preview !== undefined) commit(preview);
            }}
          />
          <div>
            <button disabled={!index} onClick={() => jump(index - 1)}>
              <ChevronLeft />
              {pdf ? "上一页" : "上一章"}
            </button>
            <button className="text-xl" onClick={() => open("aa")}>
              Aa
            </button>
            {pdf && (
              <button
                onClick={() => {
                  reflow(!flow);
                  localStorage.setItem("pdf-flow", String(!flow));
                }}
              >
                {flow ? "原页" : "文字流"}
              </button>
            )}
            <button
              disabled={index === total - 1 && offset === 1}
              onClick={() =>
                index === total - 1 ? jump(index, 1) : jump(index + 1)
              }
            >
              {index === total - 1 ? "读完" : pdf ? "下一页" : "下一章"}
              <ChevronRight />
            </button>
          </div>
        </footer>
      </Learning>
      {drawer === "aa" && (
        <Modal title="排版与纸张" close={() => open("")}>
          <div className="typeset">
            <label>
              字号 {size}px
              <input
                aria-label="字号"
                type="range"
                min={15}
                max={32}
                value={size}
                onChange={(e) => {
                  resize(+e.target.value);
                  localStorage.setItem("size", e.target.value);
                }}
              />
            </label>
            <div>
              行距
              {[1.5, 1.8, 2.1, 2.4].map((h) => (
                <button
                  key={h}
                  aria-pressed={height === h}
                  onClick={() => {
                    space(h);
                    localStorage.setItem("spacing", String(h));
                  }}
                >
                  {h}
                </button>
              ))}
            </div>
            <div>
              边距
              {["窄", "适中", "宽"].map((m, i) => (
                <button
                  key={m}
                  aria-pressed={margin === i}
                  onClick={() => {
                    inset(i);
                    localStorage.setItem("reading-margin", String(i));
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            <div>
              纸张
              {["light", "warm", "green", "dark"].map((t, i) => (
                <button
                  key={t}
                  aria-pressed={theme === t}
                  onClick={() => {
                    change(t);
                    localStorage.setItem("theme", t);
                  }}
                >
                  <span
                    style={{
                      background: ["#fff", "#f5efe2", "#e3edcd", "#000"][i],
                    }}
                  />
                  {["纯白", "暖米", "护眼绿", "纯黑"][i]}
                </button>
              ))}
            </div>
          </div>
          <small>
            轻点标题或正文留白可收起工具栏。划选文字可高亮或写批注。
          </small>
        </Modal>
      )}
      {drawer === "toc" && (
        <Modal title={pdf ? "跳转页码" : "章节目录"} close={() => open("")}>
          {pdf ? (
            <Form label="跳转" save={async (p) => jump(Number(p.page) - 1)}>
              <input
                name="page"
                required
                type="number"
                min={1}
                max={total}
                defaultValue={index + 1}
              />
            </Form>
          ) : (
            chapters.map((c, i) => (
              <button
                key={i}
                className={
                  "block w-full text-left " + (index === i ? "action" : "")
                }
                onClick={() => jump(i)}
              >
                {i + 1}. {c.name}
              </button>
            ))
          )}
        </Modal>
      )}
    </div>
  );
}
type SelectionInfo = { start: number; quote: string };
function Annotations({
  paragraphs,
  book,
  index,
  source,
  notes,
  drawer,
  close,
  jump,
}: {
  paragraphs: string[];
  book: Book;
  index: number;
  source: string;
  notes: Note[];
  drawer: boolean;
  close: () => void;
  jump: (n: Note) => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    lookup = useLookup(),
    [selection, select] = useState<SelectionInfo>(),
    [edit, setEdit] = useState<Partial<Note>>(),
    [term, setTerm] = useState("");
  const press = useRef<number>(undefined);
  function cancelPress() {
    window.clearTimeout(press.current);
  }
  useEffect(() => () => cancelPress(), []);
  const text = paragraphs.join("");
  const marks = notes.flatMap((n) =>
    n.chapter === index &&
    n.start !== undefined &&
    n.quote &&
    n.color &&
    text.startsWith(n.quote, n.start)
      ? [{ id: n.id, start: n.start, quote: n.quote, color: n.color }]
      : [],
  );
  useEffect(() => {
    function capture() {
      const s = window.getSelection(),
        el = root.current;
      if (
        !s?.rangeCount ||
        s.isCollapsed ||
        !el ||
        !el.contains(s.anchorNode) ||
        !el.contains(s.focusNode)
      ) {
        select(undefined);
        return;
      }
      const r = s.getRangeAt(0),
        prefix = document.createRange();
      prefix.selectNodeContents(el);
      prefix.setEnd(r.startContainer, r.startOffset);
      const start = prefix.toString().length,
        quote = text.slice(start, start + r.toString().length);
      select(quote.trim() ? { start, quote } : undefined);
    }
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, [text]);
  function clear() {
    window.getSelection()?.removeAllRanges();
    select(undefined);
    setEdit(undefined);
    setTerm("");
  }
  function search(word: string, start: number) {
    clear();
    lookup({
      word: word.trim().toLowerCase(),
      sentence: text.slice(Math.max(0, start - 90), start + word.length + 90),
    });
  }
  async function save(n: Partial<Note>, body: string) {
    const payload = { body, color: n.color };
    if (n.id) await api("notes/" + n.id, "PATCH", payload);
    else
      await api("notes", "POST", {
        book: book.id,
        topic: book.topic,
        chapter: index,
        source,
        kind: n.quote ? "划线" : "笔记",
        ...n,
        ...payload,
      });
    clear();
  }
  async function remove(n: Partial<Note>) {
    if (!confirm("删除这条记录及其划线？")) return;
    await api("notes/" + n.id, "DELETE");
    clear();
  }
  const markdown = [
    "# " + book.title,
    ...notes.map(
      (n) =>
        "## " +
        n.source +
        " · " +
        n.time.slice(0, 10) +
        "\n\n" +
        (n.quote ? "> " + n.quote + " （" + n.color + "）\n\n" : "") +
        n.body,
    ),
  ].join("\n\n");
  let base = 0;
  return (
    <>
      <div
        ref={root}
        onPointerDown={(e) => {
          cancelPress();
          const p = (e.target as Element).closest("p");
          if (!p || e.pointerType === "mouse" || !e.isPrimary) return;
          press.current = window.setTimeout(() => {
            const s = window.getSelection();
            if (!s || !s.isCollapsed || !p.isConnected) return;
            const range = document.createRange();
            range.selectNodeContents(p);
            s.removeAllRanges();
            s.addRange(range);
          }, 500);
        }}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onPointerMove={cancelPress}
        onClick={(e) => {
          const el = e.target as Element,
            id = el.closest<HTMLElement>("[data-note]")?.dataset.note;
          if (!id || !window.getSelection()?.isCollapsed) return;
          e.stopPropagation();
          setTerm(el.closest(".term")?.textContent || "");
          setEdit(notes.find((n) => n.id === id));
        }}
      >
        {paragraphs.map((p, i) => {
          const start = base;
          base += p.length;
          return (
            <p key={i}>
              <Text text={p} base={start} marks={marks} />
            </p>
          );
        })}
      </div>
      {selection && (
        <div
          className="markers"
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
        >
          {colors.map((color) => (
            <button
              key={color}
              aria-label={"划线 · " + color}
              onClick={() => save({ ...selection, color }, "").catch(report)}
            >
              <i data-color={color} />
            </button>
          ))}
          <button
            onClick={() => {
              setEdit({ ...selection, color: colors[0] });
              window.getSelection()?.removeAllRanges();
            }}
          >
            写批注
          </button>
          {selection.quote.length <= 100 && (
            <button onClick={() => search(selection.quote, selection.start)}>
              查词 / 复习
            </button>
          )}
          <button aria-label="取消选择" onClick={clear}>
            ×
          </button>
        </div>
      )}
      {drawer && (
        <Modal title="笔记与划线" close={close}>
          <header>
            <button className="action" onClick={() => setEdit({})}>
              ＋ 新增笔记
            </button>
            <button disabled={!notes.length} onClick={() => copyText(markdown)}>
              复制 Markdown
            </button>
          </header>
          {!notes.length && <small>划选正文可标记原文，或在此记录想法。</small>}
          {notes.map((n) => (
            <div key={n.id} className="entry">
              <button onClick={() => jump(n)} className="text-left">
                <small>{n.source} ↗</small>
              </button>
              {n.quote && (
                <blockquote onClick={() => jump(n)}>
                  <mark data-color={n.color}>{n.quote}</mark>
                </blockquote>
              )}
              <p className="whitespace-pre-wrap">{n.body}</p>
              <header>
                <button onClick={() => setEdit(n)}>编辑</button>
                <button onClick={() => remove(n).catch(report)}>删除</button>
              </header>
            </div>
          ))}
        </Modal>
      )}
      {edit && (
        <Modal title={edit.quote ? "划线与批注" : "读书笔记"} close={clear}>
          {edit.quote && (
            <>
              <blockquote>
                <mark data-color={edit.color}>{edit.quote}</mark>
              </blockquote>
              <header>
                {colors.map((c) => (
                  <button
                    key={c}
                    aria-pressed={edit.color === c}
                    onClick={() => setEdit({ ...edit, color: c })}
                  >
                    {c}
                  </button>
                ))}
              </header>
              {!drawer && (term || edit.quote.length <= 100) && (
                <button
                  className="action"
                  onClick={() => search(term || edit.quote!, edit.start!)}
                >
                  查词 / 复习 · {term || edit.quote}
                </button>
              )}
            </>
          )}
          <Form save={(p) => save(edit, p.body)}>
            <textarea
              name="body"
              required={!edit.quote}
              defaultValue={edit.body}
              placeholder="记下此刻的想法…"
            />
          </Form>
          {edit.id && (
            <button onClick={() => remove(edit).catch(report)}>删除记录</button>
          )}
        </Modal>
      )}
    </>
  );
}
