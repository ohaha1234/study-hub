import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const read = (p) => readFileSync(p, "utf8");
const [feed, radar, stories, market] = [
  "digests",
  "industry-radar",
  "kyh-stories",
  "market-gold",
].map((name) => {
  const x = JSON.parse(read("data/" + name + ".json"));
  assert.equal(x.schemaVersion, 1);
  return x;
});
function fields(obj, s) {
  for (const k of s.split(" "))
    assert.ok(typeof obj[k] === "string" && obj[k].trim(), k);
}
function phrases(ps) {
  assert.ok(ps.length);
  for (const p of ps) fields(p, "word meaning example scene");
}
function link(x) {
  assert.equal(new URL(x.url).protocol, "https:");
}
test("approved sources and actionable digests", () => {
  const names = [
    "Jeff Su",
    "Tina Huang",
    "Lenny's Podcast",
    "Dwarkesh Podcast",
    "Lex Fridman Podcast",
    "Acquired",
    "Plain English with Derek Thompson",
    "Ben Felix (Common Sense Investing)",
    "Patrick Boyle",
    "Odd Lots (Bloomberg)",
  ];
  assert.equal(feed.channels.length, 10);
  for (const [i, name] of names.entries()) {
    const c = feed.channels.find((x) => x.name === name);
    fields(c, "id name platform feedHint focus cadence url");
    link(c);
    assert.equal(c.domain, i < 5 ? "ai" : i < 7 ? "biz" : "invest");
    assert.ok(feed.items.some((d) => d.channelId === c.id));
  }
  for (const d of feed.items) {
    const c = feed.channels.find((c) => c.id === d.channelId);
    assert.equal(d.domain, c.domain);
    assert.equal(d.channelName, c.name);
    fields(
      d,
      "id creator episodeTitle publishedAt coreTakeaway actionablePrompt",
    );
    link(d);
    assert.equal(typeof d.urlVerified, "boolean");
    assert.ok(["verified_episode", "evergreen_topic"].includes(d.status));
    assert.ok(d.durationMinutes === null || d.durationMinutes > 0);
    assert.ok(d.tags.length);
    assert.equal(d.takeaways.length, 3);
    assert.ok(d.takeaways.every((x) => x.trim()));
    fields(d.listenAnchor, "range why");
    assert.equal(typeof d.listenAnchor.verified, "boolean");
    if (!d.listenAnchor.verified) {
      assert.match(d.listenAnchor.range, /待 Phase 2 字幕核对/);
      assert.doesNotMatch(d.listenAnchor.range, /\d:\d/);
    }
    phrases(d.mineablePhrases);
  }
});
test("industry coverage", () => {
  for (const tab of ["kyh", "auto"])
    assert.ok(radar.items.filter((r) => r.tab === tab).length >= 4);
  for (const r of radar.items) {
    fields(
      r,
      "id tab category title date source coreFact mechanism implication",
    );
    link(r);
    assert.equal(r.urlVerified, true);
    assert.ok(r.tags.length);
  }
  assert.equal(
    new Set(radar.items.filter((r) => r.tab === "auto").map((r) => r.category))
      .size,
    3,
  );
});
test("weekly queue and complete stories", () => {
  assert.deepEqual(
    stories.queue.map((q) => q.status),
    ["published", "published", "upcoming", "upcoming", "upcoming"],
  );
  assert.equal(stories.episodes.length, 2);
  for (const [i, e] of stories.episodes.entries()) {
    assert.equal(stories.queue[i].title, e.title);
    assert.equal(e.episodeNo, i + 1);
    fields(
      e,
      "id title subtitle conceptTag publishedAt hook summary reflectionQuestion",
    );
    assert.ok(e.durationEstMin > 0 && e.sections.length >= 4 && e.cases.length);
    assert.equal(e.keyTakeaways.length, 3);
    for (const s of e.sections) {
      fields(s, "id heading content listenScript");
      assert.ok(s.content !== s.listenScript && s.listenScript.length > 80);
    }
    for (const c of e.cases) {
      fields(c, "name fact period source");
      link(c);
    }
    phrases(e.mineableTerms);
    assert.ok([2, 3, 4].includes(e.mineableTerms.length));
  }
});
test("public prices and conversion", () => {
  fields(market, "asOfDate updatedAt dataNote");
  assert.deepEqual(
    market.macro.map((x) => x.name),
    ["S&P 500", "Nasdaq 100", "USD/CNY", "CAD/CNY"],
  );
  for (const x of market.macro) {
    fields(x, "symbol source asOfDate roleNote");
    link(x);
    assert.ok(x.value > 0 && Number.isFinite(x.change));
  }
  const { xauUsd: x, cnyPerGram: y } = market.gold;
  link(x);
  link(y);
  for (const p of x.series)
    assert.ok(Math.abs((p.value * p.fx) / 31.1035 - p.cny) < 0.005);
  assert.equal(x.series.at(-1).value, x.value);
  assert.equal(x.series.at(-1).cny, y.value);
  const f = market.framework;
  fields(f, "regime positionAssessment disclaimer");
  assert.ok(
    f.drivers.length && f.scenarios.length && f.disciplineChecklist.length,
  );
  for (const s of f.scenarios)
    fields(s, "name probabilityLabel trigger watchAction riskBoundary");
});
test("private storage boundary", () => {
  for (const name of readdirSync("data").filter((n) => n.endsWith(".json")))
    assert.doesNotMatch(
      read("data/" + name),
      /"(?:holdings?|portfolio|quantity|unitCost|costBasis|account(?:Id|Name|Number)?|password|api[_-]?key|secret|accessToken|持仓|账户|密钥)"\s*:|sk-[a-z0-9]{25,}|ghp_\w{30,}/i,
      name,
    );
  const code = read("src/lib/storage/private-portfolio.ts");
  assert.match(code, /study-hub-private/);
  assert.doesNotMatch(code, /localStorage|backup|study-hub-media|fetch\(/);
});
test("idempotent recognition card and FSRS queue", () => {
  execFileSync(process.execPath, [
    "node_modules/typescript/bin/tsc",
    "--target",
    "es2023",
    "--module",
    "commonjs",
    "--strict",
    "--skipLibCheck",
    "--outDir",
    ".tmp/v7-verify/unit",
    "src/lib/mining.ts",
    "src/lib/learning/queue.ts",
  ]);
  const req = createRequire(import.meta.url),
    lib = "../.tmp/v7-verify/unit/",
    { mine } = req(lib + "mining.js"),
    { empty } = req(lib + "learning/model.js"),
    { queue } = req(lib + "learning/queue.js");
  const db = empty(),
    p = feed.items[0].mineablePhrases[0],
    src = { id: "test", title: "Test" };
  assert.ok(mine(db, p, src));
  assert.equal(mine(db, { ...p, word: p.word.toUpperCase() }, src), false);
  assert.equal(db.contents.length, 1);
  assert.equal(db.cards.length, 1);
  assert.equal(db.cards[0].direction, "recognition");
  assert.equal(db.progress[0].state, "new");
  assert.equal(queue(db, new Date(), "Asia/Shanghai").items.length, 1);
});
