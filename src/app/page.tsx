"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Plus,
  ArrowRight,
  BookOpen,
  NotebookPen,
  CarFront,
  HeartPulse,
  Compass,
  Bookmark,
  ChevronRight,
  Check,
} from "lucide-react";
import { useList, api, Modal, Form, Notes, Cover, Progress } from "./ui";
import type { Topic, Book, Note } from "@/lib/models";
const colors = [
  "#506699",
  "#417965",
  "#bd7853",
  "#9872aa",
  "#ba6378",
  "#458eaa",
];
export default function Home() {
  const topics = useList<Topic>("topics"),
    books = useList<Book>("books"),
    notes = useList<Note>("notes");
  const [show, open] = useState(false),
    [color, pick] = useState(colors[0]);
  const b = books
    .filter((x) => x.status === "在读")
    .sort((a, b) => (b.updated || 0) - (a.updated || 0))[0];
  return (
    <div className="stack">
      <header>
        <h1>关注领域</h1>
        <button className="primary" onClick={() => open(true)}>
          <Plus />
          新增领域
        </button>
      </header>
      {b && (
        <div className="hero">
          <Cover b={b} />
          <div className="relative min-w-0">
            <small>
              <Bookmark fill="currentColor" size={16} />
              正在阅读
            </small>
            <h2>{b.title}</h2>
            <div className="by">
              {b.author} <span>·</span>{" "}
              {topics.find((t) => t.id === b.topic)?.name || "其他"}
            </div>
            <Progress b={b} />
            <Link className="primary" href={"/books/" + b.id}>
              继续阅读
              <ArrowRight />
            </Link>
          </div>
        </div>
      )}
      <section>
        <header>
          <h2>
            我的领域 <em>{topics.length}</em>
          </h2>
        </header>
        <div className="grid gap-5 md:grid-cols-2">
          {topics.map((t) => {
            const road = t.id === "autonomous-driving",
              health = t.id === "health-insurance",
              Icon = road ? CarFront : health ? HeartPulse : Compass;
            return (
              <Link className="topic panel" key={t.id} href={"/topics/" + t.id}>
                {(road || health) && (
                  <div
                    className="art"
                    style={{
                      backgroundImage:
                        "url(/" + (road ? "road" : "health") + ".svg)",
                    }}
                  />
                )}
                <header>
                  <div className="flex items-center gap-3">
                    <div
                      className="badge"
                      style={{ color: t.color, background: t.color + "18" }}
                    >
                      <Icon size={24} />
                    </div>
                    <h3>{t.name}</h3>
                  </div>
                  <ChevronRight color="#979a9e" />
                </header>
                <p>{t.description}</p>
                <small>
                  <BookOpen size={16} />
                  {books.filter((x) => x.topic === t.id).length} 本书 <span />
                  <NotebookPen size={16} />
                  {notes.filter((n) => n.topic === t.id).length} 条笔记
                </small>
              </Link>
            );
          })}
        </div>
      </section>
      <Notes recent />
      {show && (
        <Modal title="新增领域" close={() => open(false)}>
          <Form
            label="创建领域"
            save={async (p) => {
              await api("topics", "POST", { ...p, color });
              open(false);
            }}
          >
            <input name="name" required maxLength={25} placeholder="领域名称" />
            <textarea name="description" maxLength={100} placeholder="简介" />
            <small>标签色</small>
            <div className="flex gap-2">
              {colors.map((c) => (
                <button
                  type="button"
                  key={c}
                  className="swatch"
                  aria-label={c}
                  style={{ background: c }}
                  onClick={() => pick(c)}
                >
                  {color === c && <Check />}
                </button>
              ))}
            </div>
          </Form>
        </Modal>
      )}
    </div>
  );
}
