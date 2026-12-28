import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { hash, brief, privacy, lock, read } from "./pipeline/common.mjs";
import { allowed, whitelist } from "./pipeline/guard.mjs";
import {
  incremental,
  eligible,
  score,
  anchor,
  cues,
  card,
  sources,
} from "./pipeline/update-digests.mjs";
import { convert, check } from "./pipeline/update-market-gold.mjs";
import { recent } from "./pipeline/update-industry-radar.mjs";
import { parse } from "./pipeline/feeds.mjs";
function temp(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), "studyhub-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("privacy rejects nested fields, account numbers, credentials, internal tables and addresses", () => {
  for (const name of [
    "costBasis",
    "quantity",
    "gramsHeld",
    "持仓金额",
    "银行账号",
    "券商账户",
    "api_key",
    "accessToken",
    "token",
    "secret",
    "password",
    "ods_mock.mock_table",
    "test" + "@example.invalid",
    "cost\\u0042asis",
  ])
    assert.throws(() => privacy('{"a":[{"' + name + '":1}]}'), /privacy/, name);
  privacy("https://example.org/risk-assessments-continues");
});
test("ten feeds, Atom videoId, podcast guid and enclosure fallback", () => {
  assert.deepEqual(
    Object.keys(sources).sort(),
    read("data/digests.json")
      .channels.map((c) => c.id)
      .sort(),
  );
  const atom = parse(
    "<feed><entry><yt:videoId>abc</yt:videoId><title>A</title><published>2026-01-01</published></entry></feed>",
  );
  assert.equal(atom[0].id, "abc");
  const rss = parse(
    '<rss><channel><item><guid>x</guid><title>T</title><pubDate>2026-01-01</pubDate><enclosure url="https://example.org/audio"/><podcast:transcript url="https://example.org/sub"/></item></channel></rss>',
  );
  assert.equal(rss[0].id, "x");
  assert.equal(rss[0].transcript, "https://example.org/sub");
});
test("hard filters and four bounded scores", () => {
  for (const title of ["trailer", "Sponsored", "clip", "广告"])
    assert.equal(eligible({ title, duration: 500 }), false);
  assert.equal(eligible({ title: "talk", duration: 119 }), false);
  assert.equal(eligible({ title: "talk", duration: 120 }), true);
  for (const xs of [
    [2, 2, 1, 1],
    [4, 2, 2, 2],
    [3, 3, 0, 2],
    [3, 2, 2],
  ])
    assert.equal(score(xs), false);
  assert.ok(score([3, 2, 1, 1]));
});
test("timestamp coverage and transcript-backed phrases", () => {
  const lines = cues(
    "WEBVTT\n\n00:00:01.000 --> 00:00:09.000\nA trade-off matters.\n",
  );
  for (const [start, end] of [
    [0, 4],
    [3, 10],
    [3, 3],
    [-1, 4],
  ]) {
    const a = anchor({ start, end }, lines);
    assert.equal(a.verified, false);
    assert.doesNotMatch(a.range, /\d:/);
  }
  const d = {
    event: "x",
    coreTakeaway: "core",
    actionablePrompt: "why",
    scores: [2, 2, 2, 1],
    tags: ["tag"],
    takeaways: ["x", "y", "z"],
    listenAnchor: { start: 1, end: 9, why: "why" },
    mineablePhrases: [
      {
        word: "trade-off",
        meaning: "权衡",
        scene: "work",
        example: "A trade-off matters.",
      },
    ],
  };
  const x = { date: 0, id: "id" };
  assert.equal(card({}, x, lines, d).listenAnchor.verified, true);
  assert.equal(card({}, x, lines, { ...d, scores: [2, 2, 1, 1] }), undefined);
  d.mineablePhrases[0].word = "fabricated";
  assert.equal(card({}, x, lines, d), undefined);
});
test("non-reentrant lock, stale owner recovery", (t) => {
  const dir = temp(t),
    release = lock("job", dir);
  assert.equal(lock("job", dir), null);
  release();
  fs.writeFileSync(join(dir, "locks/job.lock"), "99999999");
  lock("job", dir)();
});
test("troy ounce conversion and strict one percent boundary", () => {
  assert.equal(convert(31.1034768, 7), 7);
  assert.equal(check(100, 100.99), 100);
  for (const n of [99, 101, NaN, 0, Infinity])
    assert.throws(() => check(100, n));
});
test("daily note appends only new safe cards, preserving manual edits", (t) => {
  const dir = temp(t),
    card = read("data/digests.json").items[0],
    date = "2026-01-02",
    path = join(dir, date + "-studyhub-digest.md");
  fs.writeFileSync(path, "人工笔记");
  brief([card], dir, date);
  fs.appendFileSync(path, "人工追加");
  const before = fs.readFileSync(path, "utf8");
  brief([card], dir, date);
  assert.throws(() =>
    brief([{ ...card, coreTakeaway: "持仓金额" }], dir, date),
  );
  assert.equal(fs.readFileSync(path, "utf8"), before);
  assert.ok(
    before.startsWith("人工笔记") &&
      before.endsWith("人工追加") &&
      before.includes(card.episodeTitle),
  );
});
test("publication whitelist excludes traversal, non-data and extra suffixes", () => {
  whitelist(["data/kyh-stories.json", "public/audio/kyh/ep01.m4a"]);
  for (const p of [
    "data/demo.json",
    "data/digests.json.bak",
    "public/audio/kyh/../x.m4a",
    ".env",
    "src/app/page.tsx",
  ]) {
    assert.equal(allowed(p), false);
    assert.throws(() => whitelist(["data/digests.json", p]));
  }
});
test("industry URLs deduplicated within seven days", () => {
  const now = Date.now();
  assert.deepEqual(
    recent(
      [0, 1, 2, 3, 4].map((v) => ({
        url: ["old", "new", "new", "future", "seen"][v],
        date: now + [-8 * 86400000, 0, 0, 1, 0][v],
      })),
      new Set(["seen"]),
      now,
    ),
    [{ url: "new", date: now }],
  );
});

test("unchanged feed has no extraction candidates after first scan", () => {
  const rows = [
    { id: "new", date: 2 },
    { id: "old", date: 1 },
  ];
  assert.deepEqual(incremental(rows, undefined, new Set()), [rows[0]]);
  assert.deepEqual(incremental(rows, 2, new Set([hash("new")])), []);
  assert.deepEqual(incremental(rows, 2, new Set()), [rows[0]]);
});
