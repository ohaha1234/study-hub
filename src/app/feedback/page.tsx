"use client";
import { useState } from "react";
import { useList, toast } from "../ui";
import type { Feedback } from "@/lib/models";
export default function Queue() {
  const [status, set] = useState(""),
    rows = useList<Feedback>("feedback").filter(
      (f) => !status || f.status === status,
    );
  return (
    <div className="stack">
      <header>
        <h1>反馈记录</h1>
        <select aria-label="反馈状态" onChange={(e) => set(e.target.value)}>
          <option value="">全部状态</option>
          <option>待处理</option>
          <option>开发中</option>
          <option>已上线</option>
        </select>
      </header>
      {!rows.length && (
        <div className="empty">暂无反馈，点击右上角「提意见」记录想法</div>
      )}
      {rows.map((f) => (
        <section className="panel" key={f.id}>
          <header>
            <strong>{f.category}</strong>
            <small>{f.status}</small>
          </header>
          <p className="whitespace-pre-wrap my-4">{f.body}</p>
          <small>{new Date(f.time).toLocaleString()}</small>
          <details className="mt-3">
            <summary>查看上下文</summary>
            {f.path} · {f.device}
            <br />
            关联 ID　{f.entity || "无"}
            <br />
            反馈 ID　{f.id}
          </details>
          <header>
            <button
              className="action"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(message(f));
                  toast("已复制，可发给 Antigravity / Codex");
                } catch {
                  window.prompt("剪贴板不可用，请手动复制", message(f));
                }
              }}
            >
              复制给 Antigravity / Codex
            </button>
            <a
              className="chip"
              target="_blank"
              rel="noreferrer"
              href={
                "https://github.com/ohaha1234/study-hub/issues/new?" +
                new URLSearchParams({
                  title: f.category + " · " + f.body.slice(0, 45),
                  body: message(f),
                })
              }
            >
              发到 GitHub Issue ↗
            </a>
          </header>
          <small>公开前请检查页面信息及隐私。</small>
        </section>
      ))}
    </div>
  );
}

function message(f: Feedback) {
  return [
    f.category,
    f.body,
    f.path,
    f.entity,
    f.device,
    f.status,
    f.time,
  ].join("\n");
}
