import { DAY, schedule } from "./fsrs";
import type { Library, Attempt, Progress } from "./model";
const formatters = new Map<string, Intl.DateTimeFormat>();
// Keep the budget anchored to the device's original zone while travelling.
export function day(now: Date, cutoff: number, zone: string) {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(zone, formatter);
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(now).map((x) => [x.type, x.value]),
  );
  return new Date(
    Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day - Number(+parts.hour < cutoff),
    ),
  )
    .toISOString()
    .slice(0, 10);
}
export function submit(db: Library, a: Attempt) {
  if (db.attempts.some((x) => x.eventId === a.eventId)) return db;
  const p = db.progress.find((x) => x.cardId === a.cardId);
  if (
    !p ||
    (p.lastReviewedAt && Date.parse(p.lastReviewedAt) > Date.parse(a.timestamp))
  )
    throw Error("进度冲突，请重新载入");
  const next = { ...db, attempts: [...db.attempts, a] };
  if (a.rating === "none") return next;
  if (
    (a.usedHint || a.firstTryOutcome !== "independent_correct") &&
    a.rating !== "again"
  )
    throw Error("请安排无提示复测");
  const s = schedule(p, new Date(a.timestamp), a.rating, db.policy, a.eventId);
  return {
    ...next,
    snapshots: [...db.snapshots, s],
    progress: db.progress.map((x) => (x === p ? s.afterState : x)),
  };
}
export function undo(db: Library) {
  const a = db.attempts.findLast((x) => !x.undone);
  if (!a) return db;
  const s = db.snapshots.find((x) => x.eventId === a.eventId);
  return {
    ...db,
    attempts: db.attempts.map((x) => (x === a ? { ...a, undone: true } : x)),
    progress: db.progress.map((x) =>
      s && x.cardId === a.cardId ? s.beforeState : x,
    ),
  };
}
export function queue(db: Library, now: Date, zone: string) {
  const { policy, cards, progress, extra } = db,
    date = day(now, policy.dayCutoffHour, zone);
  const attempts = db.attempts.filter((a) => !a.undone);
  const today = attempts.filter(
    (a) => day(new Date(a.timestamp), policy.dayCutoffHour, zone) === date,
  );
  const ids = new Set(today.map((a) => a.eventId));
  const newIntroducedToday = db.snapshots.filter(
    (s) => ids.has(s.eventId) && s.beforeState.state === "new",
  ).length;
  const budget = policy.dailyBudget + (extra?.date === date ? extra.count : 0);
  const remainingBudget = Math.max(0, budget - today.length);
  const hidden = new Set(db.contents.filter((x) => x.known).map((x) => x.id));
  const groups = new Map(cards.map((c) => [c.id, c.groupId]));
  const excluded = new Set(
    cards.filter((c) => hidden.has(c.contentId)).map((c) => c.id),
  );
  const skipped = new Set(
    today.filter((a) => a.rating === "none").map((a) => a.cardId),
  );
  const available = progress.filter((p) => !excluded.has(p.cardId));
  const due = available
    .filter((p) => p.state !== "new" && Date.parse(p.dueAt) <= +now)
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const next = available
    .filter((p) => p.state !== "new" && Date.parse(p.dueAt) > +now)
    .map((p) => p.dueAt)
    .sort()[0];
  const dueCount = due.length;
  const scheduled = due
    .filter((p) => !skipped.has(p.cardId))
    .slice(0, remainingBudget);
  const count =
    policy.vacationMode ||
    dueCount >= remainingBudget ||
    scheduled.length < dueCount
      ? 0
      : Math.min(
          remainingBudget - scheduled.length,
          Math.max(0, policy.newCardLimit - newIntroducedToday),
        );
  let last = groups.get(attempts.at(-1)?.cardId || "");
  const items: Progress[] = [];
  function take(pool: Progress[], n: number) {
    while (pool.length && n-- > 0) {
      const i = pool.findIndex((p) => groups.get(p.cardId) !== last);
      const [p] = pool.splice(Math.max(0, i), 1);
      items.push(p);
      last = groups.get(p.cardId);
    }
  }
  take(scheduled.slice(), scheduled.length);
  take(
    available.filter((p) => p.state === "new" && !skipped.has(p.cardId)),
    count,
  );
  return {
    items,
    date,
    today,
    budget,
    remainingBudget,
    newIntroducedToday,
    dueCount,
    backlog: dueCount - scheduled.length,
    oldest: dueCount ? Math.floor((+now - Date.parse(due[0].dueAt)) / DAY) : 0,
    next,
  };
}
export function stats(db: Library, now: Date, zone: string) {
  const first = new Map<string, Attempt>(),
    windows = new Map<string, Attempt>();
  const cutoff = db.policy.dayCutoffHour;
  for (const a of db.attempts.filter((a) => !a.undone)) {
    const key = a.cardId + "@" + day(new Date(a.timestamp), cutoff, zone);
    if (!windows.has(key)) windows.set(key, a);
    if (a.rating !== "none" && !first.has(a.cardId)) first.set(a.cardId, a);
  }
  const today = day(now, cutoff, zone);
  const delayed: Attempt[] = [];
  let eligible = 0;
  first.forEach((a) => {
    const target = new Date(
      Date.parse(day(new Date(a.timestamp), cutoff, zone)) + 7 * DAY,
    )
      .toISOString()
      .slice(0, 10);
    if (target > today) return;
    eligible++;
    const event = windows.get(a.cardId + "@" + target);
    if (event) delayed.push(event);
  });
  function score(list: Attempt[]) {
    const valid = list.filter((a) =>
      a.firstTryOutcome.startsWith("independent_"),
    );
    return {
      n: valid.length,
      correct: valid.filter((a) => a.firstTryOutcome === "independent_correct")
        .length,
    };
  }
  return {
    overall: score([...windows.values()]),
    delayed: score(delayed),
    eligible,
    hints: db.attempts.filter((a) => !a.undone && a.usedHint).length,
  };
}
