export type Topic = {
  id: string;
  name: string;
  description: string;
  color: string;
};
export type Book = {
  filename?: string;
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
export type Word = import("./learning/model").Content;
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
  podcasts: Track;
  articles: Article;
  briefings: Track;
  topics: Topic;
  books: Book;
  notes: Note;
  vocab: Word;
  feedback: Feedback;
};
export const statuses = ["想读", "在读", "已读完"],
  categories = ["界面/手感", "新功能", "Bug", "内容"];
export type Line = { lang?: string; text: string; zh?: string; start?: number };
export type Track = {
  id: string;
  title: string;
  topic: string;
  lang: string;
  chapters: string[];
  lines: Line[];
  audio?: string;
  link?: string;
  time?: string;
};
export type Article = {
  id: string;
  topic: string;
  title: string;
  summary: string;
  en?: string;
  source: string;
  url: string;
  minutes: number;
};
