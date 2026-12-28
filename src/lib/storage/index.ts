import * as fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { Tables, Book, Feedback } from "../models";
let chain = Promise.resolve();
function serial<T>(fn: () => Promise<T>) {
  const job = chain.then(fn);
  chain = job.then(
    () => {},
    () => {},
  );
  return job;
}
function repository<K extends keyof Tables>(key: K) {
  type Row = Tables[K];
  const file = "data/" + key + ".json";
  async function list(): Promise<Row[]> {
    return JSON.parse(await fs.readFile(file, "utf8"));
  }
  async function commit(rows: Row[]) {
    const tmp = file + "." + randomUUID();
    await fs.writeFile(tmp, JSON.stringify(rows, null, 2));
    await fs.rename(tmp, file);
  }
  return {
    list,
    async get(id: string) {
      return (await list()).find((r) => r.id === id);
    },
    create: (row: Row) =>
      serial(async () => {
        const rows = await list();
        if (
          key === "topics" &&
          rows.some(
            (r) =>
              (r as Tables["topics"]).name === (row as Tables["topics"]).name,
          )
        )
          throw Error("领域已存在");
        if (
          key === "vocab" &&
          rows.some(
            (r) =>
              (r as Tables["vocab"]).word === (row as Tables["vocab"]).word,
          )
        )
          throw Error("已在生词本中");
        if (key === "feedback") {
          const f = row as Feedback;
          const queue = "feedback/FEEDBACK_QUEUE.md";
          const original = await fs.readFile(queue, "utf8");
          await fs.appendFile(
            queue,
            `\n## ${f.category} · ${f.status} · ${f.id}\n\n- 时间 ${f.time}\n- 页面 ${f.path} · ${f.entity || "无关联"}\n- 设备 ${f.device}\n\n${f.body
              .split("\n")
              .map((line) => "    " + line)
              .join("\n")}\n`,
          );
          try {
            await commit([row, ...rows]);
          } catch (e) {
            await fs.writeFile(queue, original);
            throw e;
          }
        } else await commit([row, ...rows]);
        return row;
      }),
    update: (id: string, patch: Partial<Row>) =>
      serial(async () => {
        const rows = await list(),
          row = rows.find((r) => r.id === id);
        if (!row) throw Error("记录不存在");
        Object.assign(row, patch, { id });
        await commit(rows);
        return row;
      }),
    remove: (id: string) =>
      serial(async () => {
        await commit((await list()).filter((r) => r.id !== id));
        return { id };
      }),
  };
}
export const db = {
  topics: repository("topics"),
  books: repository("books"),
  notes: repository("notes"),
  vocab: repository("vocab"),
  feedback: repository("feedback"),
};
const path = (b: Book) => "uploads/books/" + b.id + "." + b.format;
export const files = {
  read: (b: Book) => fs.readFile(path(b)),
  put: (b: Book, bytes: Buffer) => fs.writeFile(path(b), bytes, { flag: "wx" }),
  remove: (b: Book) => fs.unlink(path(b)),
};
