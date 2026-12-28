"use client";
import { useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import { useState, useEffect, useRef, ReactNode } from "react";
import {
  Moon,
  Sun,
  Radar,
  ChartLine,
  LayoutGrid,
  LibraryBig,
  Layers,
  MessageCirclePlus,
  X,
  Plus,
  PenLine,
  Trash2,
} from "lucide-react";
import { media } from "@/lib/storage/files";
import { Provider } from "./player";
import { categories, Note, Book, Topic, statuses } from "@/lib/models";
import { api } from "@/lib/storage";
export { api };
export function useQuery(name: string) {
  return useSearchParams().get(name) || "";
}
export function useList<T>(url: string) {
  const [items, set] = useState<T[]>([]);
  useEffect(() => {
    let n = 0;
    const reload = () => {
      const current = ++n;
      api<T[]>(url)
        .then((data) => {
          if (n === current) set(data);
        })
        .catch(report);
    };
    reload();
    window.addEventListener("refresh-data", reload);
    window.addEventListener("focus", reload);
    window.addEventListener("storage", reload);
    return () => {
      n++;
      window.removeEventListener("refresh-data", reload);
      window.removeEventListener("focus", reload);
      window.removeEventListener("storage", reload);
    };
  }, [url]);
  return items;
}
export function toast(text: string) {
  window.dispatchEvent(new CustomEvent("notice", { detail: text }));
}
export function report(e: unknown) {
  toast(e instanceof Error ? e.message : "请检查连接后重试");
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="space-y-4">
        <header>
          <h2>{title}</h2>
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
export function Form({
  save,
  children,
  label = "保存",
}: {
  save: (p: Record<string, string>) => Promise<void>;
  children: ReactNode;
  label?: string;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        set(true);
        try {
          await save(
            Object.fromEntries(new FormData(e.currentTarget)) as Record<
              string,
              string
            >,
          );
        } catch (e) {
          fail(e instanceof Error ? e.message : "保存失败");
        } finally {
          set(false);
        }
      }}
    >
      {children}
      {error && <p className="action">{error}</p>}
      <button disabled={busy} className="primary w-full">
        {busy ? "保存中…" : label}
      </button>
    </form>
  );
}
const links = [
  ["/", "首页", LayoutGrid],
  ["/radar", "雷达", Radar],
  ["/invest", "投资", ChartLine],
  ["/vocab", "复习", Layers],
  ["/books", "书库", LibraryBig],
] as const;
function theme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0E0E10" : "#F4F3EF");
}
export function Shell({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const value = document.documentElement.dataset.theme === "dark";
    setDark(value);
    theme(value);
  }, []);
  function toggle() {
    theme(!dark);
    setDark(!dark);
    try {
      localStorage.setItem("study-hub:theme", dark ? "light" : "dark");
    } catch {
      toast("当前浏览器无法记住偏好");
    }
  }
  const [off, offline] = useState(false);
  const path = usePathname(),
    [show, open] = useState(false),
    [msg, set] = useState("");
  useEffect(() => {
    let timer: number;
    const sync = () => offline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register((process.env.NEXT_PUBLIC_BASE_PATH || "") + "/sw.js")
        .catch(() => toast("离线缓存失败，请联网重试"));

    function notice(e: Event) {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => set(""), 2600);
    }
    const feedback = () => open(true);
    window.addEventListener("reader-feedback", feedback);
    window.addEventListener("notice", notice);
    return () => {
      window.removeEventListener("reader-feedback", feedback);
      window.removeEventListener("notice", notice);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return (
    <>
      <header className="mast">
        <Link href="/">知屿 · Ying Studio</Link>
        <div className="flex">
          {!path.startsWith("/read") && (
            <button aria-label="提意见" onClick={() => open(true)}>
              <MessageCirclePlus />
            </button>
          )}
          <button
            aria-label={dark ? "切换浅色模式" : "切换暗黑模式"}
            onClick={toggle}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <nav aria-label="主导航">
        {links.map(([url, name, Icon]) => {
          const active =
            url === "/"
              ? !/^\/(books|read|feedback|vocab|radar|invest)/.test(path)
              : path.startsWith(url) ||
                (url === "/books" && path.startsWith("/read"));
          return (
            <Link
              key={url}
              href={url}
              aria-current={active ? "page" : undefined}
            >
              <Icon />
              {name}
            </Link>
          );
        })}
      </nav>
      <Provider>
        <main>
          {off && (
            <div role="status" className="mb-3 text-sm">
              离线中 · 使用本机资料，朗读需已安装语音
            </div>
          )}
          {children}
        </main>
      </Provider>
      {show && (
        <Modal close={() => open(false)} title="提意见 / 许愿">
          <Form
            label="提交反馈"
            save={async (p) => {
              await api("feedback", "POST", {
                ...p,
                path,
                entity: new URLSearchParams(location.search).get("id") || "",
                device:
                  (matchMedia("(pointer:coarse)").matches
                    ? "Mobile"
                    : "Desktop") +
                  " " +
                  innerWidth +
                  " × " +
                  innerHeight,
              });
              open(false);
              toast("已保存到本机反馈记录");
            }}
          >
            <div className="flex flex-wrap gap-2">
              {categories.map((c, i) => (
                <label className="chip" key={c}>
                  <input
                    type="radio"
                    className="sr-only"
                    name="category"
                    defaultChecked={!i}
                    value={c}
                  />
                  {c}
                </label>
              ))}
            </div>
            <textarea
              name="body"
              placeholder="哪里可以更好？也可以使用键盘语音输入…"
              required
            />
            <small>随反馈记录当前页面和设备尺寸</small>
            <Link
              href="/feedback"
              className="action"
              onClick={() => open(false)}
            >
              反馈记录
            </Link>
          </Form>
        </Modal>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  );
}
export function Notes({
  topic = "",
  book = "",
  source = "",
  recent = false,
}: {
  topic?: string;
  book?: string;
  source?: string;
  recent?: boolean;
}) {
  const notes = useList<Note>("notes").filter(
    (n) => recent || (book ? n.book === book : n.topic === topic),
  );
  const [edit, set] = useState<Partial<Note> | null>(null),
    [all, expand] = useState(false);
  return (
    <section>
      <header>
        <h2>{recent ? "最近笔记" : book ? "本书笔记" : "笔记与问题"}</h2>
        {recent ? (
          notes.length > 3 && (
            <button onClick={() => expand(!all)}>
              {all ? "收起" : "查看全部"}
            </button>
          )
        ) : (
          <button
            className="action"
            onClick={() => set({ body: window.getSelection()?.toString() })}
          >
            <Plus />
            新增笔记
          </button>
        )}
      </header>
      {!notes.length && (
        <div className="empty">
          <PenLine />{" "}
          {recent
            ? "还没有笔记，阅读时可以随手记录想法"
            : "写下你的第一条笔记或问题"}
        </div>
      )}
      {notes.slice(0, recent && !all ? 3 : undefined).map((n) => (
        <div className="panel mb-3" key={n.id}>
          <header>
            <small>
              {n.kind} · {n.source || "领域笔记"} · {n.time.slice(0, 10)}
            </small>
            <div className="flex">
              <button aria-label="编辑" onClick={() => set(n)}>
                <PenLine />
              </button>
              <button
                aria-label="删除"
                onClick={() => {
                  if (confirm("删除这条笔记？"))
                    api("notes/" + n.id, "DELETE").catch(report);
                }}
              >
                <Trash2 />
              </button>
            </div>
          </header>
          {n.quote && <blockquote>{n.quote}</blockquote>}
          <p className="whitespace-pre-wrap">{n.body}</p>
        </div>
      ))}
      {edit && (
        <Modal
          title={edit.id ? "编辑笔记" : "新增笔记"}
          close={() => set(null)}
        >
          <Form
            save={async (p) => {
              await api(
                edit.id ? "notes/" + edit.id : "notes",
                edit.id ? "PATCH" : "POST",
                edit.id ? p : { ...p, topic, book, source },
              );
              set(null);
            }}
          >
            <select name="kind" defaultValue={edit.kind}>
              {["笔记", "待研究问题", "摘录"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <textarea
              required
              name="body"
              defaultValue={edit.body}
              placeholder="记下此刻的想法…"
            />
          </Form>
        </Modal>
      )}
    </section>
  );
}
export function Cover({ b }: { b: Book }) {
  const [image, setImage] = useState("");
  useEffect(() => {
    if (b.cover)
      media("cover:" + b.id)
        .then(setImage)
        .catch(() => setImage(""));
  }, [b.id, b.cover]);
  if (image)
    return (
      <img
        className="cover actual"
        src={image}
        alt=""
        onError={() => setImage("")}
      />
    );
  return (
    <div className="cover" aria-hidden>
      <b>{b.title}</b>
      <span>{b.author || b.format}</span>
    </div>
  );
}
export function Progress({ b }: { b: Book }) {
  return (
    <div className="progress">
      <progress max={1} value={b.progress} />
      {Math.round(b.progress * 100)}%
    </div>
  );
}
export function Options({ topics }: { topics: Topic[] }) {
  return (
    <>
      {topics.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
      <option value="">其他</option>
    </>
  );
}
export function Books({ books, topics }: { books: Book[]; topics: Topic[] }) {
  return (
    <div className="shelf">
      {books.map((b) => (
        <article className="book" key={b.id}>
          <Link href={"/read/?id=" + b.id}>
            <Cover b={b} />
            <span className="badge">
              {b.status === "已读完" || b.progress >= 1
                ? "已读完"
                : b.progress
                  ? Math.max(1, Math.floor(b.progress * 100)) + "%"
                  : "未开始"}
            </span>
            <progress max={1} value={b.status === "已读完" ? 1 : b.progress} />
          </Link>
          <div className="flex-1 min-w-0">
            <Link href={"/read/?id=" + b.id}>
              <h3>{b.title}</h3>
              <small>
                {b.author} · {b.format.toUpperCase()}
              </small>
            </Link>
            <details>
              <summary>管理</summary>
              <div className="flex gap-1">
                {["status", "topic"].map((k) => (
                  <select
                    key={k}
                    aria-label={k}
                    value={b[k as "status" | "topic"]}
                    onChange={(e) =>
                      api("books/" + b.id, "PATCH", {
                        [k]: e.target.value,
                      }).catch(report)
                    }
                  >
                    {k === "status" ? (
                      statuses.map((s) => <option key={s}>{s}</option>)
                    ) : (
                      <Options topics={topics} />
                    )}
                  </select>
                ))}
              </div>
            </details>
          </div>
        </article>
      ))}
      {!books.length && <div className="empty col-span-full">暂无相关书籍</div>}
    </div>
  );
}
