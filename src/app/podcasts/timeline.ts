import type { Track } from "@/lib/models";
export function timeline(t: Track, duration?: number) {
  const weights = t.lines.map((l) =>
    Math.max(1, l.text.trim().split(/\s+/).length * 0.4 + 0.3),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  const seconds = duration || total;
  let elapsed = 0;
  const starts = t.lines.map((l, i) => {
    const start =
      duration && l.start != null ? l.start : (elapsed / total) * seconds;
    elapsed += weights[i];
    return start;
  });
  return {
    seconds,
    starts,
    at: (time: number) =>
      Math.max(
        0,
        starts.findLastIndex((x) => x <= time + 1e-6),
      ),
  };
}
export function saved(id: string) {
  try {
    return Math.max(
      0,
      Math.min(1, Number(localStorage.getItem("study:progress:" + id)) || 0),
    );
  } catch {
    return 0;
  }
}
export function clock(n: number) {
  const whole = Math.max(0, Math.round(n));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}
