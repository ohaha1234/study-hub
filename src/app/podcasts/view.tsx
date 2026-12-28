"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useList, api, Modal, Form } from "../ui";
import { usePlayer } from "../player";
import { Artwork, palette, PlayKey, usePlayback } from "./cover";
import { difficulty } from "../words";
import type { Word } from "@/lib/models";
import { useMemo } from "react";
import type { Track, Topic } from "@/lib/models";
function Episode({
  t,
  known,
  level,
  featured = false,
}: {
  t: Track;
  known: Set<string>;
  level: number;
  featured?: boolean;
}) {
  const { progress, playing, length } = usePlayback(t);
  const href = "/listen/?id=" + encodeURIComponent(t.id);
  const count = useMemo(
    () =>
      new Set(
        t.lines
          .flatMap(
            (l) => l.text.toLowerCase().match(/[a-z]+(?:['’-][a-z]+)*/g) || [],
          )
          .filter((w) => !known.has(w) && difficulty(w) >= level),
      ).size,
    [known, t, level],
  );
  const insight =
    t.id === "lex-438"
      ? "看不见的骑车人，自动驾驶系统如何预判？"
      : t.id === "lex-189"
        ? "模型预测的是健康风险，还是就诊习惯？"
        : t.lines[0].zh || t.lines[0].text;
  if (featured)
    return (
      <section className={"spotlight " + palette(t)}>
        <header>
          <b>
            {playing
              ? "正在收听"
              : progress > 0 && progress < 1
                ? "继续收听"
                : "精选推荐"}
          </b>
          <small>{t.link ? "Lex 主题改编" : t.topic}</small>
        </header>
        <Link href={href}>
          <Artwork t={t} />
          <h2>{t.title}</h2>
        </Link>
        <div className="stream-progress">
          <div>
            <progress max={1} value={progress} />
            <header>
              <small>已听 {Math.round(progress * 100)}%</small>
              <small>{length}</small>
            </header>
          </div>
          <PlayKey t={t} playing={playing} />
        </div>
      </section>
    );
  return (
    <article className={"stream-row " + palette(t)}>
      <Link href={href} aria-label={"精听 " + t.title}>
        <Artwork t={t} />
      </Link>
      <div>
        <Link href={href}>
          <small>
            {t.topic}　·　{t.lines.length} 句
          </small>
          <h3>{t.title}</h3>
          <p>{insight}</p>
        </Link>
        <header>
          <PlayKey t={t} playing={playing} caption={length} />
          <small>
            {count} 个待学{["进阶", "高阶", "专业"][level - 1]}词
          </small>
        </header>
      </div>
    </article>
  );
}
export default function Podcasts() {
  const rows = useList<Track>("podcasts"),
    topics = useList<Topic>("topics"),
    [show, set] = useState(false),
    router = useRouter(),
    p = usePlayer(),
    words = useList<Word>("vocab");
  const known = useMemo(
    () => new Set(words.filter((w) => w.known).map((w) => w.word)),
    [words],
  );
  const level = rows.length
    ? Math.min(3, Number(localStorage.getItem("level") || 2))
    : 2;
  const featured =
    rows.find((t) => t.id === p.track?.id) ||
    rows.find((t) => t.id === localStorage.getItem("study:last")) ||
    rows[0];
  return (
    <div className="stack stream">
      <header>
        <h1>播客</h1>
        <button className="primary" onClick={() => set(true)}>
          ＋ 导入新播客
        </button>
      </header>
      {featured && (
        <Episode
          key={featured.id}
          featured
          t={featured}
          known={known}
          level={level}
        />
      )}
      <section>
        <header>
          <h2>全部单集</h2>
          <small>{rows.length} 集</small>
        </header>
        {rows.map((t) => (
          <Episode key={t.id} t={t} known={known} level={level} />
        ))}
      </section>
      {show && (
        <Modal title="导入播客" close={() => set(false)}>
          <Form
            label="导入"
            save={async (p) => {
              const form = new FormData();
              Object.entries(p).forEach(([k, v]) => form.set(k, v));
              const t = await api<Track>("podcasts", "POST", form);
              router.push("/listen/?id=" + t.id);
            }}
          >
            <input required name="title" placeholder="标题" />
            <select name="topic">
              {topics.map((t) => (
                <option key={t.id}>{t.name}</option>
              ))}
            </select>
            <input type="url" name="audio" placeholder="音频 URL（可选）" />
            <input name="file" type="file" accept=".mp3,.m4a" />
            <textarea
              name="text"
              required
              placeholder="粘贴英文逐字稿，自动断句。也可逐行填写 [00:05] English sentence."
            />
            <small>上传文件优先。无时间戳时按句长估算音频位置。</small>
          </Form>
        </Modal>
      )}
    </div>
  );
}
