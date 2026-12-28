import fs from "node:fs";
import { run, read, save, command, get, hash, brief, log } from "./common.mjs";
import { scan, seconds, extract, strings, plain } from "./feeds.mjs";
const yt = (id) => "https://www.youtube.com/feeds/videos.xml?channel_id=" + id;
export const sources = {
  jeff: yt("UCwAnu01qlnVg1Ai2AbtTMaA"),
  tina: yt("UC2UXDak6o7rBm23k3Vv5dww"),
  dwarkesh: yt("UCXl4i9dYBrFOabk0xGmbkRA"),
  lex: yt("UCSHZKyawb77ixDdsGog4iWA"),
  ben: yt("UCDXTQ8nWmx_EhZ2v-kp7QxA"),
  boyle: yt("UCASM0cgfkJxQ1ICmRilfHLw"),
  lenny: "https://api.substack.com/feed/podcast/10845.rss",
  plain: "https://feeds.megaphone.fm/plain-english",
  acquired: "https://feeds.transistor.fm/acquired",
  odd: "https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/8a94442e-5a74-4fa2-8b8d-ae27003a8d6b/982f5071-765c-403d-969d-ae27003a8d83/podcast.rss",
};
export function eligible(x) {
  return !(
    (x.duration > 0 && x.duration < 120) ||
    /\b(?:shorts|trailers?|teasers?|promo|advertisement|sponsored|clips?|highlights?|excerpt|preview|replay fragment)\b|预告|广告|片段|残段/i.test(
      x.title,
    )
  );
}
export function score(xs) {
  return (
    Array.isArray(xs) &&
    xs.length === 4 &&
    xs.every((x, i) => Number.isInteger(x) && x > 0 && x <= [3, 3, 2, 2][i]) &&
    xs.reduce((a, b) => a + b, 0) >= 7
  );
}
export function cues(s) {
  if (/^\s*[\[{]/.test(s)) {
    const data = JSON.parse(s);
    return (data.segments || data)
      .map((c) => ({
        start: +(c.startTime ?? c.start),
        end: +(c.endTime ?? c.end),
        text: c.body || c.text,
      }))
      .filter((c) => c.text && c.end > c.start);
  }
  return s
    .replaceAll("\r", "")
    .split(/\n\s*\n/)
    .flatMap((block) => {
      const m = block.match(/([\d:.,]+) --> ([\d:.,]+).*\n([\s\S]+)/);
      return m
        ? [{ start: seconds(m[1]), end: seconds(m[2]), text: plain(m[3]) }]
        : [];
    });
}
export function anchor({ start, end, why }, lines) {
  const stamp = (n) =>
    String(Math.floor(n / 60)).padStart(2, "0") +
    ":" +
    String(n % 60).padStart(2, "0");
  const verified =
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end > start &&
    [start, end].every((t) => lines.some((c) => c.start <= t && c.end >= t));
  return {
    range: verified ? stamp(start) + "–" + stamp(end) : "待 Phase 2 字幕核对",
    verified,
    why,
  };
}
async function subtitles(x) {
  if (!x.video) return x.transcript ? cues(await get(x.transcript)) : [];
  if (!/^[\w-]{11}$/.test(x.video)) return [];
  fs.mkdirSync(".tmp", { recursive: true });
  const cwd = fs.mkdtempSync(".tmp/sub-");
  try {
    x.duration = +command(
      "yt-dlp",
      ["--ignore-config", "--no-playlist", "--print", "duration", x.url],
      { cwd },
    );
    if (!eligible(x) || !(x.duration >= 120)) return [];
    command(
      "yt-dlp",
      [
        "--ignore-config",
        "--no-playlist",
        "--skip-download",
        "--write-subs",
        "--write-auto-subs",
        "--sub-langs",
        "en,en-US",
        "--sub-format",
        "vtt",
        "-o",
        "video.%(ext)s",
        x.url,
      ],
      { cwd },
    );
    const file = fs.readdirSync(cwd).find((p) => p.endsWith(".vtt"));
    return file ? cues(fs.readFileSync(cwd + "/" + file, "utf8")) : [];
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}
const spec =
  "按新事实、机制、迁移价值、可核验性四项评分 scores:[0-3,0-3,0-2,0-2]。给出 event(事件唯一短名)、coreTakeaway(60字内)、takeaways(3条字符串)、actionablePrompt、tags(字符串数组)、listenAnchor:{start,end,why}起止整数秒、mineablePhrases:[{word,meaning,example,scene}]，1至2个C1/C2英文短语，word与example必须原样出现在字幕里。";
export function card(c, x, lines, d) {
  if (
    !d ||
    !score(d.scores) ||
    !strings([
      d.event,
      d.coreTakeaway,
      d.actionablePrompt,
      d.listenAnchor?.why,
    ]) ||
    d.coreTakeaway.length > 60 ||
    !strings(d.tags) ||
    !strings(d.takeaways, 3)
  )
    return;
  const text = lines
    .map((l) => l.text)
    .join(" ")
    .toLowerCase();
  if (
    !Array.isArray(d.mineablePhrases) ||
    ![1, 2].includes(d.mineablePhrases.length) ||
    !d.mineablePhrases.every(
      (p) =>
        strings([p.word, p.example, p.meaning, p.scene]) &&
        [p.word, p.example].every((s) => text.includes(s.toLowerCase())),
    )
  )
    return;
  return {
    id: hash(x.id).slice(0, 24),
    domain: c.domain,
    channelId: c.id,
    channelName: c.name,
    creator: c.name,
    episodeTitle: x.title,
    publishedAt: new Date(x.date).toISOString().slice(0, 10),
    durationMinutes: Math.ceil(x.duration / 60) || null,
    url: x.url,
    urlVerified: true,
    status: "verified_episode",
    coreTakeaway: d.coreTakeaway,
    takeaways: d.takeaways,
    actionablePrompt: d.actionablePrompt,
    listenAnchor: anchor(d.listenAnchor, lines),
    tags: d.tags,
    mineablePhrases: d.mineablePhrases.map(
      ({ word, meaning, example, scene }) => ({
        word,
        meaning,
        example,
        scene,
      }),
    ),
  };
}
// First run starts at the newest release. Later runs retry missing captions,
// without spending model tokens on an unrelated historical backlog.
export function incremental(rows, since, seen) {
  const floor = since ?? rows[0]?.date;
  return rows.filter((x) => x.date >= floor && !seen.has(hash(x.id)));
}
await run(import.meta, "digests", async (state) => {
  const path = "data/digests.json",
    feed = read(path),
    feeds = await scan(sources),
    seen = new Set(state.seen),
    best = new Map(),
    starts = { ...state.starts };
  let pending = 0;
  for (const c of feed.channels) {
    const rows = feeds[c.id] || [];
    log(c.id + " entries " + rows.length);
    if (!rows.length) continue;
    starts[c.id] ??= rows[0].date;
    starts[c.id] = Math.max(starts[c.id], rows[0].date - 14 * 86400000);
    for (const x of incremental(rows, starts[c.id], seen)) {
      const id = hash(x.id);
      if (
        feed.items.some(
          (d) => d.url.split("&t=")[0] === x.url || d.id === id.slice(0, 24),
        )
      )
        continue;
      if (!eligible(x)) {
        seen.add(id);
        continue;
      }
      if (!x.video && !x.transcript) {
        pending++;
        continue;
      }
      let lines;
      try {
        lines = await subtitles(x);
      } catch (e) {
        if (e.code === "ENOENT") {
          log(c.id + " yt-dlp unavailable");
          pending++;
          break;
        }
        lines = [];
      }
      if (!eligible(x)) {
        seen.add(id);
        continue;
      }
      if (!lines.length) {
        pending++;
        continue;
      }
      const d = extract(
        spec,
        x.title +
          "\n" +
          lines
            .map((l) => l.start + "-" + l.end + " " + l.text)
            .join("\n")
            .slice(0, 100000),
      );
      seen.add(id);
      const item = card(c, x, lines, d);
      if (item) {
        const event = hash(d.event.toLowerCase().replace(/\s/g, ""));
        if (
          !state.events?.includes(event) &&
          (!best.has(event) || best.get(event).density < d.scores[0])
        )
          best.set(event, { item, density: d.scores[0] });
      }
    }
  }
  const cards = [...best.values()].map((x) => x.item);
  log("accepted " + cards.length + " missing captions " + pending);
  if (cards.length) {
    const counts = {};
    feed.items = [...cards, ...feed.items].filter(
      (d) => (counts[d.channelId] = (counts[d.channelId] || 0) + 1) <= 10,
    );
    while (Buffer.byteLength(JSON.stringify(feed, null, 2)) >= 499999) {
      const i = feed.items.findLastIndex((d) => counts[d.channelId] > 1);
      if (i < 0) throw Error("digest size");
      counts[feed.items[i].channelId]--;
      feed.items.splice(i, 1);
    }
    save(path, feed, () => brief(cards));
  }
  state.starts = starts;
  state.events = [...(state.events || []), ...best.keys()].slice(-2000);
  state.seen = [...seen].slice(-5000);
});
