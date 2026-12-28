import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
mkdirSync(".tmp", { recursive: true });
execFileSync(process.execPath, [
  "node_modules/typescript/bin/tsc",
  "--target",
  "es2023",
  "--module",
  "commonjs",
  "--strict",
  "--skipLibCheck",
  "--outDir",
  ".tmp/tests",
  "src/lib/learning/backup.ts",
  "src/lib/learning/culture.ts",
]);
const require = createRequire(import.meta.url);
const { empty, add, defaults } = require("../.tmp/tests/model.js");
const { submit, undo, queue, stats, day } = require("../.tmp/tests/queue.js");
const {
  recall,
  DAY,
  schedule,
  previewIntervals,
} = require("../.tmp/tests/fsrs.js");
const { inspect, backup } = require("../.tmp/tests/backup.js");
const now = new Date("2026-01-01T08:00:00Z"),
  zone = "Asia/Shanghai",
  later = (ms) => new Date(+now + ms);
function fixture(n = 1) {
  const d = empty();
  for (let i = 0; i < n; i++)
    add(d, {
      id: "word" + i,
      word: "test" + i,
      sense: "demo",
      lang: "en",
      meaning: "测试",
      source: { id: "demo", title: "test" },
      version: 1,
      phonetic: "",
      example: "Take a test.",
    });
  return d;
}
function attempt(i, index = 0, rating = "good", time = now, usedHint = false) {
  return {
    eventId: String(i),
    sessionId: "one",
    cardId: "word" + index + ":recognition",
    timestamp: time.toISOString(),
    timezone: zone,
    localDate: day(time, 0, zone),
    usedHint,
    userResponse: "自评",
    firstTryOutcome: usedHint
      ? "assisted"
      : rating === "again"
        ? "independent_wrong"
        : rating === "none"
          ? "skipped"
          : "independent_correct",
    rating,
    undone: false,
  };
}
test("FSRS-5 initial ratings, R(S), read-only previews and retention", () => {
  const p = fixture().progress[0],
    copy = structuredClone(p);
  assert.deepEqual(previewIntervals(p, now, defaults), [
    600000,
    DAY,
    3 * DAY,
    16 * DAY,
  ]);
  assert.deepEqual(copy, p);
  assert.equal(recall(3, 3), 0.9);
  assert(
    previewIntervals(p, now, { ...defaults, desiredRetention: 0.97 })[2] <
      3 * DAY,
  );
});
test("independent, forgotten, assisted, corrected, next day, skipped", () => {
  let d = submit(fixture(2), attempt(1));
  d = submit(d, attempt(2, 0, "again", later(3 * DAY)));
  assert.equal(d.progress[0].state, "relearning");
  assert.equal(d.progress[0].lapses, 1);
  d = submit(d, attempt(3, 1, "again", later(3 * DAY), true));
  assert.equal(queue(d, later(3 * DAY + 599999), zone).items.length, 0);
  d = submit(d, attempt(4, 0, "good", later(3 * DAY + 600000)));
  d = submit(d, attempt(5, 1, "good", later(4 * DAY)));
  const next = submit(d, attempt(6, 0, "none", later(4 * DAY)));
  assert.deepEqual(next.progress, d.progress);
  assert.deepEqual(
    next.attempts.map((a) => a.firstTryOutcome),
    [
      "independent_correct",
      "independent_wrong",
      "assisted",
      "independent_correct",
      "independent_correct",
      "skipped",
    ],
  );
  assert.deepEqual(stats(next, later(4 * DAY), zone).overall, {
    n: 3,
    correct: 2,
  });
  assert.throws(() => submit(d, attempt(7, 0, "good", later(6 * DAY), true)));
});
test("idempotence after restart and undo restores previous due", () => {
  const a = attempt(1),
    first = submit(fixture(), a),
    d = structuredClone(submit(first, attempt(2, 0, "again", later(8 * DAY))));
  assert.equal(submit(d, a), d);
  const reverted = undo(d);
  assert.deepEqual(reverted.progress, first.progress);
  assert(reverted.attempts[1].undone);
  assert.equal(submit(reverted, d.attempts[1]), reverted);
});
function load(used, due, introduced) {
  let d = fixture(due + used + 10);
  d.progress.slice(0, due).forEach((p, i) =>
    Object.assign(p, {
      state: "review",
      dueAt: later(-(i + 1) * DAY).toISOString(),
    }),
  );
  for (let i = 0; i < used; i++)
    d = submit(d, attempt(i, i + due, i < introduced ? "good" : "none"));
  return d;
}
test("B20 used6 due40 => 14 due only and 26 outstanding", () => {
  const d = load(6, 40, 0),
    old = structuredClone(d.progress),
    q = queue(d, now, zone);
  assert.equal(q.items.length, 14);
  assert.equal(q.oldest, 40);
  assert.equal(q.backlog, 26);
  assert(q.items.every((p) => p.state === "review"));
  assert.deepEqual(d.progress, old);
});
test("B20 used16 due1 introduced3 => 1 + 2", () => {
  const d = load(16, 1, 3);
  assert.deepEqual(
    queue(d, now, zone).items.map((p) => p.state),
    ["review", "new", "new"],
  );
  d.policy.vacationMode = true;
  assert.equal(queue(d, now, zone).items.length, 1);
  d.policy.dailyBudget = 0;
  assert.equal(queue(d, now, zone).items.length, 0);
});
test("JSON isolated replay, ID relations, queue, corruption and conflicts", () => {
  const d = undo(
    submit(submit(fixture(2), attempt(1)), attempt(2, 1, "again")),
  );
  const file = JSON.parse(JSON.stringify(backup(d)));
  const restored = inspect(file, empty()).data;
  assert.deepEqual(restored, d);
  assert.deepEqual(queue(restored, now, zone), queue(d, now, zone));
  assert.throws(() => inspect(file, submit(fixture(2), attempt("local"))));
  file.data.progress[0].reps++;
  assert.throws(() => inspect(file, empty()));
});
test("DST cutoff and midnight", () => {
  assert.equal(
    day(new Date("2026-03-08T07:59Z"), 4, "America/New_York"),
    "2026-03-07",
  );
  assert.equal(
    day(new Date("2026-03-08T08:00Z"), 4, "America/New_York"),
    "2026-03-08",
  );
  assert.equal(day(later(8 * 3600000), 4, zone), "2026-01-01");
});
test("direction independent, sibling spacing and duplicate import", () => {
  const d = fixture(2);
  add(d, d.contents[0], "listening");
  add(d, d.contents[0], "listening");
  assert.equal(d.cards.length, 3);
  const next = submit(d, attempt(1));
  assert.equal(next.progress[2].reps, 0);
  assert.equal(queue(next, now, zone).items[0].cardId, "word1:recognition");
  assert.equal(d.progress[0].reps, 0);
});
test("7th day coverage excludes assisted then corrected", () => {
  let d = fixture(10);
  for (let i = 0; i < 10; i++) d = submit(d, attempt(i, i));
  for (let i = 0; i < 9; i++)
    d = submit(
      d,
      attempt(10 + i, i, i < 6 ? "good" : "again", later(7 * DAY), i === 8),
    );
  d = submit(d, attempt(20, 8, "good", later(7 * DAY + 600000)));
  const result = stats(d, later(8 * DAY), zone);
  assert.deepEqual(result.delayed, { n: 8, correct: 6 });
  assert.equal(result.eligible, 10);
});
const {
  sceneContent,
  collect,
  preflight,
  importBatch,
  undoBatch,
} = require("../.tmp/tests/culture.js");
const pack = require("../data/culture-packs.json");
test("culture: independent transfer prompt, known exclusion, FSRS and backup", () => {
  assert.equal(new Set(pack.cards.map((c) => c.id)).size, 10);
  for (const row of pack.cards) {
    const c = sceneContent(pack.title, row);
    assert(c.culture.key && c.culture.test !== c.example);
    const d = collect(empty(), c);
    const cardId = queue(d, now, zone).items[0].cardId;
    const reviewed = submit(d, { ...attempt(1), cardId });
    assert.equal(reviewed.progress[0].dueAt, later(3 * DAY).toISOString());
    assert.deepEqual(collect(reviewed, c), reviewed);
    assert.equal(
      queue(collect(reviewed, c, true), later(3 * DAY), zone).items.length,
      0,
    );
    assert.deepEqual(inspect(backup(reviewed), empty()).data.contents[0], c);
  }
});
test("preflight UTF-8, quoted CSV, JSON aliases, batch boundaries and history", () => {
  const original = submit(fixture(), attempt(1));
  const csv =
    '\ufeffphrase,translation,context,title\r\n Test0 ,DEMO,x,y\r\n"Fine, then",好吧,"Say ""ok""\nnow",show\r\n,missing,x,y\r\na,b\r\n"unfinished';
  const plan = preflight(csv, "a.csv", original);
  assert.deepEqual(
    [plan.fresh.length, plan.duplicates.length, plan.bad.length],
    [1, 1, 3],
  );
  assert.equal(plan.fresh[0].example, 'Say "ok"\nnow');
  const first = importBatch(original, plan);
  const json = JSON.stringify([
    { term: "fine,  then", note: "好吧" },
    { expression: "fine, then", meaning: "随便" },
    { word: "FINE, THEN", meaning: "随便" },
    null,
    {},
  ]);
  const p = preflight(json, "b.json", first);
  assert.deepEqual(
    [p.fresh.length, p.duplicates.length, p.bad.length, p.multiple.length],
    [1, 2, 2, 1],
  );
  const second = importBatch(first, p);
  const reviewed = submit(second, {
    ...attempt(2),
    cardId: second.cards.at(-1).id,
  });
  assert.deepEqual(
    importBatch(reviewed, preflight(json, "x.json", reviewed)),
    reviewed,
  );
  assert.deepEqual(undoBatch(reviewed), first);
  assert.deepEqual(undoBatch(first), original);
  assert.deepEqual(
    undoBatch(submit(first, attempt(3, 0, "hard", later(3 * DAY)))),
    submit(original, attempt(3, 0, "hard", later(3 * DAY))),
  );
});
test("Language Reactor TSV and nested word/phrase JSON", () => {
  const phrase = {
    subtitles: [null, "How so?"],
    hTranslations: [null, "怎么说？"],
    reference: { diocoDocName: "Show" },
  };
  const rows = [
    { itemType: "PHRASE", context: { phrase } },
    {
      itemType: "WORD",
      word: { text: "so" },
      wordTranslationsArr: ["如此"],
      context: { phrase },
    },
  ];
  const p = preflight(JSON.stringify(rows), "a.json", empty());
  assert.deepEqual(
    p.fresh.map((c) => [c.word, c.meaning, c.source.title]),
    [
      ["How so?", "怎么说？", "Show"],
      ["so", "如此", "Show"],
    ],
  );
  const d = importBatch(empty(), p);
  assert.equal(
    preflight("WORD\tHow so?\t怎么说？\tso\tso\tADV\tC1\t如此", "a.csv", d)
      .duplicates.length,
    1,
  );
});
test("current Reactor key prefix, phrase subtitle and embedded audio reference", () => {
  const csv = [
    "WORD|demo|en",
    "WORD",
    "A demo.",
    "一个示范",
    "demo",
    "demo",
    "NOUN",
    "C1",
    "示范",
    "YOUTUBE",
    "en",
    "zh",
    "",
    "",
    "",
    "",
    "Video",
  ].join("\t");
  const p = preflight(csv, "reactor.csv", empty());
  assert.deepEqual(
    p.fresh.map((c) => [c.word, c.meaning, c.source.title]),
    [["demo", "示范", "Video"]],
  );
  const json = JSON.stringify([
    {
      itemType: "PHRASE",
      key: "abc",
      audio: { dataURL: "data:audio/mpeg;base64,AAAA" },
      context: {
        phrase: {
          subtitles: { 1: "That's it." },
          mTranslations: { 1: "就是这样" },
        },
      },
    },
  ]);
  assert.equal(
    preflight(json, "reactor.json", empty()).fresh[0].audioRef,
    "reactor.json#abc",
  );
});

test("V6: episodes keep distinct FSRS identities and complete prompts", () => {
  assert.equal(pack.title, "The Rehearsal · S01E01");
  assert.equal(pack.episodes.length, 5);
  let db = empty();
  for (const [i, p] of pack.episodes.entries()) {
    assert.equal(p.title, "The Rehearsal · S01E0" + (i + 2));
    assert.ok(
      p.cards.length >= 6 && p.questions.length >= 2 && p.sources.length >= 2,
    );
    assert.equal(p.registers.length, 3);
    for (const r of p.registers) assert.ok(r.example.includes(r.focus));
    for (const c of p.cards) {
      for (const field of "id word type scene literal meaning example tone test key".split(
        " ",
      ))
        assert.ok(c[field]?.trim());
      db = collect(db, sceneContent(p.title, c));
    }
  }
  assert.equal(db.cards.length, 30);
  assert.deepEqual(inspect(backup(db), empty()).data.cards, db.cards);
});
test("V6: notes and wishes merge without losing local edits or legacy data", () => {
  const d = empty(),
    time = now.toISOString();
  d.notes = [
    {
      id: "n",
      chapter: 1,
      start: 5,
      quote: "hello",
      color: "薄荷绿",
      time,
      body: "memo",
      source: "test",
      kind: "划线",
      book: "sample",
      topic: "",
    },
  ];
  d.wishes = [
    {
      id: "w",
      title: "Title",
      detail: "",
      time,
      type: "书籍",
      status: "待准备",
    },
  ];
  const restored = inspect(JSON.parse(JSON.stringify(backup(d))), empty()).data;
  assert.deepEqual(restored, d);
  const local = structuredClone(d);
  local.wishes[0].status = "已就绪";
  assert.deepEqual(inspect(backup(d), local).data, local);
  assert.deepEqual(inspect(backup(empty()), local).data, local);
  d.notes[0].start = -1;
  assert.throws(() => inspect(backup(d), empty()));
  d.notes[0].start = 5;
  d.wishes[0].title = " ";
  assert.throws(() => inspect(backup(d), empty()));
});

test("V6.1: all forty scenes retain identity and structured transfer cues", () => {
  const ids = [
    "door",
    "gamble",
    "kidding",
    "blog",
    "pulp",
    "shutdown",
    "chest",
    "trivia",
    "sacred",
    "eat",
  ];
  for (let ep = 2; ep <= 6; ep++)
    for (let i = 1; i <= 6; i++) ids.push("s01e0" + ep + "-" + i);
  const rows = [pack, ...pack.episodes].flatMap((p) => p.cards);
  assert.deepEqual(
    rows.map((c) => c.id),
    ids,
  );
  for (const row of rows) {
    const { culture } = sceneContent("episode", row);
    for (const k of ["pattern", "usageScene", "exampleZh", "pitfall"])
      assert.ok(culture[k].trim());
    assert.notEqual(culture.usageScene, culture.pitfall);
    assert.ok(culture.dialogue.length >= 2 && culture.dialogue.length <= 4);
    for (const { speaker, line } of culture.dialogue)
      assert.ok(speaker.trim() && line.trim());
  }
});
test("V6.1: old and new cards round trip with only local media references", () => {
  const c = sceneContent(pack.title, pack.cards[0], "culture-photo:door");
  const d = collect(empty(), c);
  const file = JSON.parse(JSON.stringify(backup(d)));
  assert.deepEqual(file.attachments, []);
  assert.deepEqual(inspect(file, empty()).data, d);
  for (const k of ["pattern", "usageScene", "exampleZh", "pitfall", "dialogue"])
    delete c.culture[k];
  c.culture.dialogue = [{ speaker: "", line: "" }];
  assert.throws(() => inspect(backup(d), empty()));
  delete c.culture.dialogue;
  delete c.photo;
  assert.deepEqual(inspect(backup(d), empty()).data, d);
  c.photo = "data:image/jpeg;base64,AAAA";
  assert.throws(() => inspect(backup(d), empty()));
});
