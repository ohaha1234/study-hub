"use client";
import { useState } from "react";
import type { Word } from "@/lib/models";
import { useList, api, Modal, report } from "../ui";
import { Layers } from "lucide-react";
import Link from "next/link";
function Meaning({ w }: { w: Word }) {
  return (
    <div className="space-y-3 mt-3">
      <p>
        {w.phonetic}　{w.meaning || "暂未补充释义"}
      </p>
      <blockquote>{w.sentence}</blockquote>
      <Link href={"/books/" + w.book} className="action">
        {w.source}
      </Link>
    </div>
  );
}
export default function Vocab() {
  const words = useList<Word>("vocab"),
    [deck, set] = useState<Word[]>([]),
    [back, flip] = useState(false),
    [busy, wait] = useState(false),
    w = deck[0];
  async function mark(known: boolean) {
    wait(true);
    try {
      await api("vocab/" + w.id, "PATCH", { known });
      set(deck.slice(1));
      flip(false);
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack">
      <header>
        <h1>生词本</h1>
        <button
          className="primary"
          disabled={!words.length}
          onClick={() =>
            set([...words].sort((a, b) => Number(a.known) - Number(b.known)))
          }
        >
          <Layers />
          刷词卡片
        </button>
      </header>
      {!words.length && (
        <Link href="/books" className="empty">
          去书库阅读 EPUB，点击英文单词即可收藏 →
        </Link>
      )}
      {words.map((v) => (
        <section key={v.id} className="panel">
          <header>
            <h2>{v.word}</h2>
            <small>{v.known ? "已掌握" : "待复习"}</small>
          </header>
          <Meaning w={v} />
        </section>
      ))}
      {w && (
        <Modal
          title={"剩余 " + deck.length + " 个词"}
          close={() => {
            set([]);
            flip(false);
          }}
        >
          <button className="drop w-full" onClick={() => flip(!back)}>
            <b className="text-3xl">{w.word}</b>
            {back ? "收起释义" : "点击翻转"}
          </button>
          {back && (
            <>
              <Meaning w={w} />
              <div className="flex justify-around">
                <button disabled={busy} onClick={() => mark(false)}>
                  再复习
                </button>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => mark(true)}
                >
                  记住了
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
