"use client";
import { useState, useEffect } from "react";
import { Books, useList, api, Options, report, toast } from "../ui";
import { Book, Topic, statuses } from "@/lib/models";
import { UploadCloud } from "lucide-react";
export default function Library() {
  const topics = useList<Topic>("topics"),
    books = useList<Book>("books");
  const [q, search] = useState(""),
    [status, filter] = useState(""),
    [topic, set] = useState(""),
    [busy, wait] = useState(false),
    [area, limit] = useState("*");
  useEffect(
    () => set(new URLSearchParams(location.search).get("topic") || ""),
    [],
  );
  async function upload(files: FileList) {
    if (busy) return;
    wait(true);
    const list = Array.from(files);
    for (const file of list) {
      const data = new FormData();
      data.set("topic", topic);
      data.set("file", file);
      try {
        await api("books", "POST", data);
        search("");
        filter("");
        limit("*");
        toast("已加入书库");
      } catch (e) {
        report(e);
      }
    }
    wait(false);
  }
  return (
    <div className="stack">
      <h1>我的书库</h1>
      <section
        className="panel space-y-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files);
        }}
      >
        <header>
          <h3>导入电子书</h3>
          <label>
            关联领域{" "}
            <select value={topic} onChange={(e) => set(e.target.value)}>
              <Options topics={topics} />
            </select>
          </label>
        </header>
        <label className="drop">
          <UploadCloud size={28} />
          {busy ? "正在导入…" : "点击选择或拖放电子书"}
          <small>EPUB / PDF · 每本最多 64 MB</small>
          <input
            className="sr-only"
            disabled={busy}
            type="file"
            multiple
            accept=".epub,.pdf"
            onChange={(e) => {
              if (e.target.files) upload(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </section>
      <section>
        <div className="flex flex-wrap gap-2 mb-5">
          <input
            className="flex-1 min-w-40"
            type="search"
            placeholder="搜索书名或作者"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="筛选状态"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">全部状态</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="筛选领域"
            value={area}
            onChange={(e) => limit(e.target.value)}
          >
            <option value="*">全部领域</option>
            <Options topics={topics} />
          </select>
        </div>
        <Books
          books={books.filter(
            (b) =>
              (!status || status === b.status) &&
              (area === "*" || b.topic === area) &&
              (b.title + b.author).toLowerCase().includes(q.toLowerCase()),
          )}
          topics={topics}
        />
      </section>
    </div>
  );
}
