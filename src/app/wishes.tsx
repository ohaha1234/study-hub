"use client";
import { useState } from "react";
import { BookmarkPlus } from "lucide-react";
import { kinds, stages, type Wish } from "@/lib/learning/model";
import { api, Form, Modal, toast, useList, report } from "./ui";
export function ShelfHelp() {
  return (
    <details className="shelf-help">
      <summary>Mac 随身书架 · iCloud Drive 导入指南</summary>
      <p>在 Mac 选择文件时按 ⇧⌘G，粘贴以下目录，按 ⌘A 多选。</p>
      <p className="select-all">
        ~/Documents/Codex/2026-12-25/zlibrary/outputs/随身书架
      </p>
      <p>
        将所需文件复制到 iCloud Drive，等待同步。在 iPhone / iPad 的「文件」App
        确认文件可下载，再回到知屿「书库」点「选择电子书」→「选取文件」→「浏览」→
        iCloud Drive，点「选择」多选 .epub / .pdf
        并打开。按内容去重，离线副本仅存本机。
      </p>
    </details>
  );
}
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Markdown 已复制");
  } catch {
    prompt("请复制 Markdown", text);
  }
}
export default function Wishes({
  home,
  kind = "剧集/电影",
}: {
  home?: boolean;
  kind?: Wish["type"];
}) {
  const [open, set] = useState(false),
    rows = useList<Wish>("wishes");
  return (
    <>
      <button
        className={home ? "wishlist panel" : "action"}
        onClick={() => set(true)}
      >
        <BookmarkPlus />
        {home ? "最近想看 / 想读预约单" : "预约单"}
        {home && (
          <small>
            {rows.filter((w) => w.status === "待准备").length} 项待准备　→
          </small>
        )}
      </button>
      {open && (
        <Modal title="最近想看 / 想读预约单" close={() => set(false)}>
          <Form
            label="加入预约单"
            save={async (p) => {
              if (!p.title.trim()) throw Error("请填写标题");
              await api("wishes", "POST", { ...p, title: p.title.trim() });
              document
                .querySelector<HTMLFormElement>("dialog[open] form")
                ?.reset();
            }}
          >
            <select aria-label="类型" name="type" defaultValue={kind}>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <input required name="title" placeholder="标题（必填）" />
            <input
              name="detail"
              placeholder="季集、作者、链接或想看的点（选填）"
            />
          </Form>
          <ShelfHelp />
          <button
            className="action"
            disabled={!rows.length}
            onClick={() =>
              copyText(
                [
                  "# 最近想看 / 想读预约单",
                  "请只处理待准备项。为剧集、电影和播客核对原文并制作 C1→C2 伴看或精听包，为书籍查找合法可用版本。",
                  ...rows.map(
                    (w) =>
                      "- [" +
                      (w.status === "已完成" ? "x" : " ") +
                      "] **" +
                      w.type +
                      " · " +
                      w.title +
                      "** · " +
                      w.status +
                      " · " +
                      w.time.slice(0, 10) +
                      (w.detail ? "\n  - " + w.detail : ""),
                  ),
                ].join("\n"),
              )
            }
          >
            一键复制预约单给助手
          </button>
          {rows.map((w) => (
            <div className="border-t pt-3" key={w.id}>
              <small>
                {w.type} · {w.time.slice(0, 10)}
              </small>
              <h3>{w.title}</h3>
              <p>{w.detail}</p>
              <header>
                <button
                  className="chip"
                  title="切换状态"
                  onClick={() =>
                    api("wishes/" + w.id, "PATCH", {
                      status: stages[(stages.indexOf(w.status) + 1) % 3],
                    }).catch(report)
                  }
                >
                  {w.status} ↻
                </button>
                <button
                  onClick={() => {
                    if (confirm("移除这条预约？"))
                      api("wishes/" + w.id, "DELETE").catch(report);
                  }}
                >
                  移除
                </button>
              </header>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}
