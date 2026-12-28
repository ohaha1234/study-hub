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
  Sun,
  Moon,
  Coffee,
} from "lucide-react";
import { api, report, Modal, Notes, Form } from "../ui";
import type { Book, Chapter } from "@/lib/models";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Learning, Text } from "../words";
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
function PdfText({ doc, index }: { doc: PDFDocumentProxy; index: number }) {
  const [text, set] = useState("");
  useEffect(() => {
    let live = true;
    doc
      .getPage(index + 1)
      .then((p) => p.getTextContent())
      .then((c) => {
        if (live)
          set(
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
  }, [doc, index]);
  return <Text text={text} />;
}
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
    el.scrollTop = pdf
      ? 0
      : ratio.current * Math.max(0, el.scrollHeight - el.clientHeight);
    let timer: number,
      dirty = true;
    function save() {
      if (!dirty) return;
      dirty = false;
      api(url, "PATCH", {
        chapter: index,
        ratio: pdf ? 0 : ratio.current,
        progress: (index + (pdf ? 1 : ratio.current)) / total,
      }).catch((e) => {
        dirty = true;
        report(e);
      });
    }
    function scroll() {
      if (pdf) return;
      const max = el.scrollHeight - el.clientHeight;
      ratio.current =
        max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
      move(ratio.current);
      dirty = true;
      clearTimeout(timer);
      timer = window.setTimeout(save, 450);
    }
    timer = window.setTimeout(save, 150);
    el.addEventListener("scroll", scroll);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", save);
    return () => {
      el.removeEventListener("scroll", scroll);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", save);
      clearTimeout(timer);
      save();
    };
  }, [b, index, total, pdf, url]);
  function jump(i: number) {
    if (i !== index) {
      ratio.current = 0;
      move(0);
      go(i);
    }
    open("");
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
  return (
    <div className={"reader " + theme}>
      <header>
        <Link href="/books" aria-label="书库">
          <ChevronLeft />
        </Link>
        <strong className="truncate flex-1">{b.title}</strong>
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
        <div className="paper" ref={pane}>
          <article style={{ fontSize: size, lineHeight: height }}>
            {pdf ? (
              flow ? (
                <PdfText key={index} doc={pdf} index={index} />
              ) : (
                <PdfPage doc={pdf} index={index} />
              )
            ) : (
              <>
                <small>CHAPTER　{String(index + 1).padStart(2, "0")}</small>
                <h2>{chapter.name}</h2>
                {chapter.paragraphs.map((text, i) => (
                  <p key={i}>
                    <Text text={text} />
                  </p>
                ))}
              </>
            )}
            <Notes book={id} topic={b.topic} source={source} />
          </article>
        </div>
        <footer>
          <div>
            {pdf && (
              <button onClick={() => reflow(!flow)}>
                {flow ? "原页" : "文字"}
              </button>
            )}
            {(!pdf || flow) && (
              <>
                <button
                  aria-label="行距"
                  onClick={() => {
                    const h = height === 1.8 ? 2.2 : height === 2.2 ? 1.5 : 1.8;
                    space(h);
                    localStorage.setItem("spacing", String(h));
                  }}
                >
                  ↕ {height}
                </button>
                <button
                  onClick={() => {
                    resize(Math.max(15, size - 2));
                    localStorage.setItem(
                      "size",
                      String(Math.max(15, size - 2)),
                    );
                  }}
                >
                  A−
                </button>
                <button
                  onClick={() => {
                    resize(Math.min(34, size + 2));
                    localStorage.setItem(
                      "size",
                      String(Math.min(34, size + 2)),
                    );
                  }}
                >
                  A+
                </button>
              </>
            )}
            {["light", "warm", "dark"].map((t, i) => {
              const Icon = [Sun, Coffee, Moon][i];
              return (
                <button
                  key={t}
                  title={["浅色", "护眼", "暗色"][i]}
                  aria-pressed={theme === t}
                  onClick={() => {
                    change(t);
                    localStorage.setItem("theme", t);
                  }}
                >
                  <Icon />
                </button>
              );
            })}
          </div>
          <div>
            <button disabled={!index} onClick={() => jump(index - 1)}>
              <ChevronLeft />
              {pdf ? "上一页" : "上一章"}
            </button>
            <small>
              {index + 1} / {total}　
              {Math.round(((index + (pdf ? 1 : offset)) / total) * 100)}%
            </small>
            <button
              disabled={index === total - 1}
              onClick={() => jump(index + 1)}
            >
              {pdf ? "下一页" : "下一章"}
              <ChevronRight />
            </button>
          </div>
        </footer>
      </Learning>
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
      {drawer === "note" && (
        <Modal title={page} close={() => open("")}>
          <Notes book={id} topic={b.topic} source={source} />
        </Modal>
      )}
    </div>
  );
}
