import {
  grades,
  type Grade,
  type Progress,
  type Policy,
  type ScheduleSnapshot,
} from "./model";
// https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm/0eb4a73e143e81ab9b1fea6c6f8e431762902956
export const weights = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575,
  0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655,
  0.6621,
] as const;
const w = weights,
  factor = 19 / 81;
export const DAY = 86400000;
export const recall = (days: number, S: number) =>
  S > 0 ? (1 + (factor * Math.max(0, days)) / S) ** -0.5 : 0;
const initialD = (g: number) => w[4] - Math.exp(w[5] * (g - 1)) + 1;
export function schedule(
  p: Progress,
  now: Date,
  rating: Grade,
  policy: Policy,
  eventId: string,
): ScheduleSnapshot {
  const g = grades.indexOf(rating) + 1,
    S = p.stability,
    D = p.difficulty;
  const days = p.lastReviewedAt
    ? Math.max(0, (+now - Date.parse(p.lastReviewedAt)) / DAY)
    : 0;
  const R = recall(days, S);
  let stability: number;
  if (!p.reps) stability = w[g - 1];
  else if (days < 1) stability = S * Math.exp(w[17] * (g - 3 + w[18]));
  else if (g === 1)
    stability = Math.min(
      S / Math.exp(w[17] * w[18]),
      w[11] * D ** -w[12] * ((S + 1) ** w[13] - 1) * Math.exp(w[14] * (1 - R)),
    );
  else
    stability =
      S *
      (1 +
        Math.exp(w[8]) *
          (11 - D) *
          S ** -w[9] *
          Math.expm1(w[10] * (1 - R)) *
          (g === 2 ? w[15] : g === 4 ? w[16] : 1));
  stability = Math.max(0.01, Math.min(36500, stability));
  const difficulty = Math.max(
    1,
    Math.min(
      10,
      !p.reps
        ? initialD(g)
        : w[7] * initialD(4) +
            (1 - w[7]) * (D - (w[6] * (g - 3) * (10 - D)) / 9),
    ),
  );
  const interval = Math.min(
    36500,
    Math.max(
      1,
      Math.round((stability * (policy.desiredRetention ** -2 - 1)) / factor),
    ),
  );
  const dueAt = new Date(
    +now + (g === 1 ? 600000 : interval * DAY),
  ).toISOString();
  const afterState: Progress = {
    ...p,
    state:
      g === 1
        ? p.state === "new" || p.state === "learning"
          ? "learning"
          : "relearning"
        : "review",
    difficulty,
    stability,
    dueAt,
    lastReviewedAt: now.toISOString(),
    reps: p.reps + 1,
    lapses: p.lapses + Number(g === 1 && p.state === "review"),
  };
  return {
    eventId,
    engineVersion: "fsrs-5",
    beforeState: { ...p },
    afterState,
    scheduledDueAt: dueAt,
    policy: { ...policy },
  };
}
export function previewIntervals(p: Progress, now: Date, policy: Policy) {
  return grades.map(
    (g) =>
      Date.parse(schedule(p, now, g, policy, "preview").scheduledDueAt) - +now,
  );
}
