export type Content = {
  id: string;
  word: string;
  lang: string;
  sense: string;
  meaning: string;
  phonetic: string;
  example: string;
  source: { id: string; title: string };
  audio?: string;
  audioRef?: string;
  batch?: string;
  photo?: string;
  mined?: boolean;
  culture?: {
    pattern?: string;
    usageScene?: string;
    exampleZh?: string;
    pitfall?: string;
    dialogue?: { speaker: string; line: string }[];
    scene: string;
    literal: string;
    tone: string;
    test: string;
    key: string;
    type: string;
  };
  version: number;
  known?: boolean;
};
export type Card = {
  id: string;
  contentId: string;
  direction: "recognition" | "listening";
  cardType: "self";
  groupId: string;
};
export type Progress = {
  cardId: string;
  state: "new" | "learning" | "review" | "relearning";
  dueAt: string;
  lastReviewedAt: string | null;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
};
export const grades = ["again", "hard", "good", "easy"] as const;
export type Grade = (typeof grades)[number];
export type Attempt = {
  eventId: string;
  sessionId: string;
  cardId: string;
  timestamp: string;
  localDate: string;
  timezone: string;
  usedHint: boolean;
  userResponse: string;
  firstTryOutcome:
    "independent_correct" | "independent_wrong" | "assisted" | "skipped";
  rating: Grade | "none";
  undone: boolean;
  revealedAt?: string;
  hintAt?: string;
};
export type Policy = {
  dailyBudget: number;
  newCardLimit: number;
  desiredRetention: number;
  vacationMode: boolean;
  dayCutoffHour: number;
};
export const defaults: Policy = {
  dailyBudget: 20,
  newCardLimit: 5,
  desiredRetention: 0.9,
  vacationMode: false,
  dayCutoffHour: 4,
};
export type ScheduleSnapshot = {
  eventId: string;
  engineVersion: "fsrs-5";
  beforeState: Progress;
  afterState: Progress;
  scheduledDueAt: string;
  policy: Policy;
};
export const kinds = ["剧集/电影", "播客", "书籍"] as const;
export const stages = ["待准备", "已就绪", "已完成"] as const;
export const colors = ["琥珀黄", "薄荷绿", "淡粉"] as const;
export type Wish = {
  id: string;
  title: string;
  detail: string;
  type: (typeof kinds)[number];
  status: (typeof stages)[number];
  time: string;
};
export type Annotation = {
  id: string;
  book: string;
  topic: string;
  source: string;
  kind: string;
  time: string;
  body: string;
  chapter?: number;
  start?: number;
  quote?: string;
  color?: (typeof colors)[number];
};
export type Library = {
  notes?: Annotation[];
  wishes?: Wish[];
  contents: Content[];
  cards: Card[];
  progress: Progress[];
  attempts: Attempt[];
  snapshots: ScheduleSnapshot[];
  policy: Policy;
  extra?: { date: string; count: number };
};
export function empty(): Library {
  return {
    contents: [],
    cards: [],
    progress: [],
    attempts: [],
    snapshots: [],
    policy: { ...defaults },
  };
}
export function add(
  db: Library,
  c: Content,
  direction: Card["direction"] = "recognition",
) {
  if (!db.contents.some((x) => x.id === c.id)) db.contents.push(c);
  const id = c.id + ":" + direction;
  if (db.cards.some((x) => x.id === id)) return;
  db.cards.push({
    id,
    contentId: c.id,
    direction,
    cardType: "self",
    groupId: c.id,
  });
  db.progress.push({
    cardId: id,
    state: "new",
    lastReviewedAt: null,
    dueAt: new Date(0).toISOString(),
    difficulty: 0,
    stability: 0,
    reps: 0,
    lapses: 0,
  });
}
