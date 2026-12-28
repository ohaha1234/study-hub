import {
  colors,
  kinds,
  stages,
  grades,
  type Library,
  type Policy,
} from "./model";
import { submit } from "./queue";
const tables = [
  "contents",
  "cards",
  "progress",
  "attempts",
  "snapshots",
] as const;
function canonical(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
function check(condition: unknown): asserts condition {
  if (!condition) throw Error("备份损坏、版本不兼容或历史冲突，原记录已保留");
}
export function valid(p: Policy) {
  return (
    [p.dailyBudget, p.newCardLimit, p.dayCutoffHour].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    ) &&
    p.dayCutoffHour < 24 &&
    Number.isFinite(p.desiredRetention) &&
    p.desiredRetention >= 0.7 &&
    p.desiredRetention <= 0.99 &&
    typeof p.vacationMode === "boolean"
  );
}
function manifest(d: Library) {
  return {
    ...Object.fromEntries(tables.map((k) => [k, d[k].length])),
    ...(d.notes ? { notes: d.notes.length } : {}),
    ...(d.wishes ? { wishes: d.wishes.length } : {}),
  };
}
export function backup(data: Library) {
  return {
    schemaVersion: 1,
    engineVersion: "fsrs-5",
    exportedAt: new Date().toISOString(),
    manifest: manifest(data),
    attachments: [],
    data,
  };
}
const str = (s: unknown) => typeof s === "string" && s.length > 0;
function unique(ids: string[]) {
  check(ids.every(str) && new Set(ids).size === ids.length);
}
export function inspect(file: ReturnType<typeof backup>, local: Library) {
  const d = file.data;
  check(
    file.schemaVersion === 1 &&
      file.engineVersion === "fsrs-5" &&
      Number.isFinite(Date.parse(file.exportedAt)) &&
      same(manifest(d), file.manifest) &&
      valid(d.policy) &&
      same(file.attachments, []),
  );
  for (const rows of [d.notes, d.wishes]) {
    if (rows === undefined) continue;
    check(Array.isArray(rows));
    unique(rows.map((x) => x.id));
    for (const row of rows)
      check(str(row.time) && Number.isFinite(Date.parse(row.time)));
  }
  for (const w of d.wishes ?? [])
    check(
      str(w.title) &&
        w.title.trim() &&
        typeof w.detail === "string" &&
        kinds.includes(w.type) &&
        stages.includes(w.status),
    );
  for (const n of d.notes ?? []) {
    check(
      [n.body, n.kind, n.book, n.topic, n.source].every(
        (x) => typeof x === "string",
      ),
    );
    const pos = (x?: number) => Number.isSafeInteger(x) && x! >= 0;
    check(n.chapter === undefined || pos(n.chapter));
    if (n.quote !== undefined || n.start !== undefined || n.color !== undefined)
      check(
        str(n.book) &&
          str(n.quote) &&
          pos(n.chapter) &&
          pos(n.start) &&
          colors.includes(n.color!),
      );
  }
  unique(d.contents.map((c) => c.id));
  unique(d.cards.map((c) => c.id));
  unique(d.progress.map((c) => c.cardId));
  unique(d.attempts.map((c) => c.eventId));
  unique(d.snapshots.map((c) => c.eventId));
  for (const c of d.contents)
    check(
      [c.word, c.lang, c.sense, c.source.id, c.source.title].every(str) &&
        [c.phonetic, c.example, c.meaning].every(
          (x) => typeof x === "string",
        ) &&
        Number.isInteger(c.version) &&
        c.version > 0 &&
        (c.photo === undefined ||
          (str(c.photo) && !/^(data|blob):/i.test(c.photo))) &&
        (!c.culture ||
          [
            c.culture.pattern,
            c.culture.usageScene,
            c.culture.exampleZh,
            c.culture.pitfall,
          ].every((v) => v === undefined || str(v))) &&
        (c.culture?.dialogue === undefined ||
          (Array.isArray(c.culture.dialogue) &&
            c.culture.dialogue.length >= 2 &&
            c.culture.dialogue.length <= 4 &&
            c.culture.dialogue.every(
              (d) => str(d?.speaker) && str(d?.line),
            ))) &&
        (!c.audio || c.audio === "speech") &&
        (c.known === undefined || typeof c.known === "boolean"),
    );
  for (const c of d.cards)
    check(
      d.contents.some((x) => x.id === c.contentId) &&
        ["recognition", "listening"].includes(c.direction) &&
        c.cardType === "self" &&
        str(c.groupId),
    );
  check(
    d.progress.length === d.cards.length &&
      d.snapshots.length ===
        d.attempts.filter((a) => a.rating !== "none").length,
  );
  const states = new Map(
    d.cards.map((c) => [
      c.id,
      {
        cardId: c.id,
        state: "new" as const,
        dueAt: new Date(0).toISOString(),
        lastReviewedAt: null,
        difficulty: 0,
        stability: 0,
        reps: 0,
        lapses: 0,
      } as Library["progress"][number],
    ]),
  );
  const logs = new Map(d.snapshots.map((s) => [s.eventId, s]));
  for (const a of d.attempts) {
    const p = states.get(a.cardId);
    check(
      p &&
        str(a.sessionId) &&
        str(a.timezone) &&
        /^\d{4}-\d\d-\d\d$/.test(a.localDate) &&
        new Date(a.timestamp).toISOString() === a.timestamp &&
        typeof a.userResponse === "string" &&
        typeof a.usedHint === "boolean" &&
        typeof a.undone === "boolean",
    );
    if (a.rating === "none") {
      check(a.firstTryOutcome === "skipped");
      continue;
    }
    check(
      grades.includes(a.rating) &&
        (a.rating === "again"
          ? ["assisted", "independent_wrong"].includes(a.firstTryOutcome)
          : a.firstTryOutcome === "independent_correct"),
    );
    const s = logs.get(a.eventId);
    check(s && valid(s.policy));
    const replay = submit(
      { ...d, progress: [p], attempts: [], snapshots: [], policy: s.policy },
      a,
    );
    check(same(replay.snapshots[0], s));
    if (!a.undone) states.set(a.cardId, s.afterState);
  }
  for (const p of d.progress) check(same(p, states.get(p.cardId)));
  // Only accept a superset. Never discard divergent events or local-only cards.
  for (const k of ["contents", "cards", "attempts", "snapshots"] as const) {
    const signature = (x: unknown) =>
      canonical(k === "contents" ? { ...(x as object), known: undefined } : x);
    const rows = new Set(d[k].map(signature));
    check(local[k].every((x) => rows.has(signature(x))));
  }
  check(
    !d.extra ||
      (/^\d{4}-\d\d-\d\d$/.test(d.extra.date) &&
        Number.isSafeInteger(d.extra.count) &&
        d.extra.count >= 0),
  );
  return {
    data: {
      ...d,
      ...(local.notes ? { notes: merge(d.notes, local.notes) } : {}),
      ...(local.wishes ? { wishes: merge(d.wishes, local.wishes) } : {}),
    },
    added: d.cards.length - local.cards.length,
    merged: d.attempts.length - local.attempts.length,
    skipped: local.cards.length,
  };
}

// Local edits win when the same item occurs in both snapshots.
function merge<T extends { id: string }>(incoming?: T[], local?: T[]) {
  if (!local) return incoming;
  const ids = new Set(local.map((x) => x.id));
  return [...local, ...(incoming ?? []).filter((x) => !ids.has(x.id))];
}
