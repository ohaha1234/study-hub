export type Topic = {
  id: string;
  name: string;
  description: string;
  color: string;
};
export type Book = {
  id: string;
  title: string;
  author: string;
  format: "epub" | "pdf";
  topic: string;
  status: string;
  chapter: number;
  ratio: number;
  progress: number;
  updated?: number;
};
export type Chapter = { name: string; paragraphs: string[] };
export type Note = {
  id: string;
  topic: string;
  book: string;
  source: string;
  kind: string;
  body: string;
  time: string;
};
export type Word = {
  id: string;
  word: string;
  phonetic: string;
  meaning: string;
  sentence: string;
  book: string;
  source: string;
  known: boolean;
  nextReviewAt: string | null;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
};
export type Feedback = {
  id: string;
  category: string;
  body: string;
  path: string;
  entity: string;
  device: string;
  time: string;
  status: string;
};
export type Tables = {
  topics: Topic;
  books: Book;
  notes: Note;
  vocab: Word;
  feedback: Feedback;
};
export const statuses = ["想读", "在读", "已读完"],
  categories = ["界面/手感", "新功能", "Bug", "内容"];
