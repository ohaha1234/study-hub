"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Books, Notes, useList } from "../../ui";
import type { Topic, Note, Book } from "@/lib/models";
import { Headphones, Radio, ChevronLeft } from "lucide-react";
export default function Detail() {
  const { slug } = useParams<{ slug: string }>(),
    topics = useList<Topic>("topics"),
    t = topics.find((t) => t.id === slug);
  const books = useList<Book>("books").filter((b) => b.topic === slug),
    notes = useList<Note>("notes").filter((n) => n.topic === slug);
  if (!t) return <Link href="/">返回关注领域</Link>;
  return (
    <div className="stack">
      <section>
        <Link className="action mb-4" href="/">
          <ChevronLeft />
          关注领域
        </Link>
        <h1 style={{ color: t.color }}>{t.name}</h1>
        <p className="my-3">{t.description}</p>
        <small>
          {books.length} 本书 · {notes.length} 条笔记
        </small>
      </section>
      <section>
        <header>
          <h2>关联书籍</h2>
          <Link className="action" href={"/books?topic=" + slug}>
            去书库添加 →
          </Link>
        </header>
        <Books books={books} topics={topics} />
      </section>
      <Notes topic={slug} source={t.name} />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="panel">
          <small>
            <Headphones />
            第二期
          </small>
          <h3 className="my-2">英语播客精听</h3>
          <p>对照逐字稿，逐句循环收听，随手收藏表达。</p>
        </div>
        <div className="panel">
          <small>
            <Radio />
            第三期
          </small>
          <h3 className="my-2">领域近况</h3>
          <p>今晚选好感兴趣的{t.name}话题，明早收听专属简报。</p>
        </div>
      </div>
    </div>
  );
}
