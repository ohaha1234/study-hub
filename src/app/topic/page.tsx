"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useQuery } from "../ui";
import { Books, Notes, useList } from "../ui";
import type { Topic, Note, Book } from "@/lib/models";
import { Menu } from "../briefings/view";
import { ChevronLeft } from "lucide-react";
export default function Page() {
  return (
    <Suspense fallback={<small>载入中…</small>}>
      <Detail />
    </Suspense>
  );
}
function Detail() {
  const slug = useQuery("id"),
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
        <h1>{t.name}</h1>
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
      <h2>领域近况</h2>
      <Menu key={slug} domain={t.name} />
      <Notes topic={slug} source={t.name} />
      <Link className="action" href="/podcasts">
        英语播客精听 →
      </Link>
      <Link className="action" href="/briefings">
        查看全部领域简报 →
      </Link>
    </div>
  );
}
