"use client";
import Wishes from "./wishes";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import { api, Form, Modal, report, useList } from "./ui";
import { ReviewSummary } from "./vocab/view";
import type { Topic, Book, Track, Article } from "@/lib/models";

import feed from "../../data/digests.json";
import stories from "../../data/kyh-stories.json";
import market from "../../data/market-gold.json";
const directions = [
  {
    name: "行为经济学",
    description: "从日常选择认识偏差、激励与决策。",
    label: "BEHAVIORAL ECONOMICS",
  },
  {
    name: "城市与建筑",
    description: "从街道与建筑读懂一座城市的历史。",
    label: "CITIES & ARCHITECTURE",
  },
];

export default function Studio() {
  const topics = useList<Topic>("topics"),
    books = useList<Book>("books"),
    tracks = useList<Track>("podcasts"),
    articles = useList<Article>("articles");
  const [show, open] = useState(false);
  async function create(name: string, description: string) {
    name = name.trim();
    if (
      !name ||
      topics.some((t) => t.name === name) ||
      [
        "行业与 AI 雷达",
        "投资与黄金看板",
        "随身书库",
        "英语与文化精听",
        "全部",
      ].includes(name)
    )
      throw Error("请填写未使用的领域名");
    await api("topics", "POST", {
      name,
      description: description.trim() || "收集相关书籍、近况与学习笔记。",
    });
    open(false);
  }
  function domain(t: Topic) {
    return {
      name: t.name,
      href: "/topic/?id=" + encodeURIComponent(t.id),
      stats:
        books.filter((b) => b.topic === t.id).length +
        " 本书 · " +
        articles.filter((a) => a.topic === t.name).length +
        " 条近况",
    };
  }
  const cards = [
    {
      name: "行业与 AI 雷达",
      label: "INDUSTRY & AI",
      description: "追踪健康险和智能驾驶，读懂 AI 与商业决策。",
      href: "/radar/",
      stats:
        feed.channels.filter((x) => x.domain !== "invest").length +
        " 频道 · " +
        feed.items.filter((x) => x.domain !== "invest").length +
        " 篇精华 · " +
        stories.episodes.length +
        " 期 KYH 故事",
    },
    {
      name: "投资与黄金看板",
      label: "GOLD & MARKETS",
      description: "对照金价与汇率，按纪律复核资产配置。",
      href: "/invest/",
      stats:
        "XAU/USD " +
        market.gold.xauUsd.value +
        " · " +
        market.macro.length +
        " 锚点 · " +
        feed.items.filter((x) => x.domain === "invest").length +
        " 期代听",
    },
    {
      name: "英语与文化精听",
      label: "ENGLISH IN CONTEXT",
      description: "逐句听播客，也听懂剧集里的言外之意。",
      href: "/podcasts/?tab=culture",
      stats:
        tracks.length +
        " 集播客 · " +
        tracks.reduce((n, t) => n + t.lines.length, 0) +
        " 句精听",
    },
    {
      name: "随身书库",
      label: "PERSONAL LIBRARY",
      description: "把想读的书带在身边，接着上次的位置读。",
      href: "/books/",
      stats:
        books.length +
        " 本藏书 · " +
        books.filter((b) => b.status === "在读").length +
        " 本在读",
    },
  ];
  return (
    <div className="studio">
      <ReviewSummary />
      <Wishes home />
      <h1>学习领域</h1>
      <div className="domains">
        {cards.map((c, i) => (
          <Link key={c.href} className="domain" href={c.href}>
            <span className="eyebrow">
              {String(i + 1).padStart(2, "0")} / {c.label}
            </span>
            <h2>{c.name}</h2>
            <p>{c.description}</p>
            <footer>
              {c.stats}
              <ArrowUpRight />
            </footer>
          </Link>
        ))}
      </div>
      <h3>拓展方向</h3>
      <div className="v7-folders">
        {topics.map(domain).map((t) => (
          <Link key={t.href} href={t.href}>
            {t.name} <small>{t.stats}</small>
            <ArrowUpRight />
          </Link>
        ))}
      </div>
      <div className="panel future">
        <button onClick={() => open(true)}>
          <Plus />
          新增学习领域
        </button>
        {directions
          .filter((d) => !topics.some((t) => t.name === d.name))
          .map((d) => (
            <button
              key={d.name}
              onClick={() => create(d.name, d.description).catch(report)}
            >
              <span>
                {d.name}
                <small>{d.description}</small>
              </span>
              <span className="action">激活</span>
            </button>
          ))}
      </div>
      {show && (
        <Modal title="新增学习领域" close={() => open(false)}>
          <Form save={(p) => create(p.name, p.description)}>
            <input name="name" required placeholder="领域名称" />
            <textarea name="description" placeholder="你想研究什么？" />
          </Form>
        </Modal>
      )}
    </div>
  );
}
