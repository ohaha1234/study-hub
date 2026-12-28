import type { Article, Track } from "./models";
export function http(s: string) {
  if (s && !/^https?:\/\//i.test(s)) throw Error("请填写完整的网页链接");
  return s ? new URL(s).href : "";
}
export function script(items: Article[], lang: string): Track {
  const en = lang === "en-US",
    lines: Track["lines"] = [
      {
        text: en
          ? "Good morning. Here is your personal briefing."
          : "早上好，今天为你选了" + items.length + "条动态。",
      },
    ];
  for (const topic of new Set(items.map((a) => a.topic))) {
    lines.push({
      text: en
        ? "Next, " +
          ({ 智驾: "autonomous driving", 健康险: "health insurance" }[topic] ||
            topic) +
          "."
        : "接下来关注" + topic + "。",
    });
    items
      .filter((a) => a.topic === topic)
      .forEach((a, i) =>
        lines.push({
          lang:
            en && a.en
              ? "en-US"
              : /[一-龥]/.test(a.title + a.summary)
                ? "zh-CN"
                : "en-US",
          text:
            en && a.en
              ? "Story " + (i + 1) + ". " + a.en
              : (/[一-龥]/.test(a.title + a.summary)
                  ? "第" + (i + 1) + "条，" + a.title + "。"
                  : "Story " + (i + 1) + ". " + a.title + ". ") + a.summary,
        }),
      );
  }
  lines.push({
    text: en
      ? "That wraps up your briefing. Have a good day."
      : "以上就是今天的简报，祝你一路顺利。",
  });
  return {
    id: crypto.randomUUID(),
    lang,
    lines,
    time: new Date().toISOString(),
    topic: items.every((a) => a.topic === items[0].topic)
      ? items[0].topic
      : "简报",
    chapters: [],
    title: "今日简报 · " + items.length + " 条动态",
    audio: "",
  };
}
