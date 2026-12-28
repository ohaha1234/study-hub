import { db, files } from "@/lib/storage";
import { parseBook } from "@/lib/epub";
import { categories, statuses, Book } from "@/lib/models";
import { randomUUID } from "node:crypto";
export const dynamic = "force-dynamic";
async function handle(req: Request) {
  const [key, id, action] = new URL(req.url).pathname.slice(5).split("/");
  const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  try {
    if (!Object.hasOwn(db, key)) return json(null, 404);
    const table = db[key as keyof typeof db];
    if (req.method === "GET") {
      if (!id) return json(await table.list());
      const row = await table.get(id);
      if (!row) return json(null, 404);
      if (key === "books" && action === "content") {
        const book = row as Book,
          bytes = await files.read(book);
        return book.format === "pdf"
          ? new Response(new Uint8Array(bytes), {
              headers: {
                "Content-Type": "application/pdf",
                "Cache-Control": "private, no-store",
              },
            })
          : json((await parseBook(bytes)).chapters);
      }
      return json(row);
    }
    if (
      req.headers.get("origin") &&
      new URL(req.headers.get("origin")!).host !== req.headers.get("host")
    )
      return json(null, 403);
    const uid = randomUUID(),
      time = new Date().toISOString();
    if (req.method === "POST" && !id && key === "books") {
      const form = await req.formData(),
        file = form.get("file"),
        topic = String(form.get("topic") || "");
      if (
        !(file instanceof File) ||
        file.size > 64 * 1024 * 1024 ||
        !file.size ||
        !/[.](epub|pdf)$/i.test(file.name)
      )
        throw Error("请选择 64 MB 内的 EPUB 或 PDF");
      if (topic && !(await db.topics.get(topic))) throw Error("领域不存在");
      const bytes = Buffer.from(await file.arrayBuffer());
      const b: Book = {
        id: uid,
        topic,
        title: file.name.replace(/\.\w+$/, ""),
        author: "",
        format: /\.pdf$/i.test(file.name) ? "pdf" : "epub",
        chapter: 0,
        ratio: 0,
        progress: 0,
        status: "想读",
      };
      if (b.format === "epub") {
        try {
          const info = await parseBook(bytes);
          b.title = info.title || b.title;
          b.author = info.author;
        } catch {
          throw Error("无法解析 EPUB，请选择未加密的文字版电子书");
        }
      } else if (!bytes.subarray(0, 1024).includes("%PDF-"))
        throw Error("PDF 格式无效");
      await files.put(b, bytes);
      try {
        return json(await db.books.create(b));
      } catch (e) {
        await files.remove(b);
        throw e;
      }
    }
    if (req.method === "DELETE" && key === "notes" && id)
      return json(await db.notes.remove(id));
    const p = await req.json();
    const str = (field: string, required = false) => {
      const v = typeof p[field] === "string" ? p[field].trim() : "";
      if ((required && !v) || v.length > 12000) throw Error("请检查输入内容");
      return v;
    };
    const choice = (field: string, options: string[]) => {
      const value = str(field, true);
      if (!options.includes(value)) throw Error("选项无效");
      return value;
    };
    const book = str("book"),
      source = str("source");
    if (req.method === "POST" && !id)
      switch (key) {
        case "topics":
          return json(
            await db.topics.create({
              id: uid,
              name: str("name", true),
              description: str("description"),
              color: /^#[a-f0-9]{6}$/i.test(p.color) ? p.color : "#506699",
            }),
          );
        case "notes":
          return json(
            await db.notes.create({
              id: uid,
              book,
              source,
              topic: str("topic"),
              body: str("body", true),
              kind: str("kind", true),
              time,
            }),
          );
        case "feedback":
          return json(
            await db.feedback.create({
              id: uid,
              time,
              status: "待处理",
              category: choice("category", categories),
              body: str("body", true),
              path: str("path"),
              entity: str("entity"),
              device: str("device"),
            }),
          );
        case "vocab":
          return json(
            await db.vocab.create({
              id: uid,
              book,
              source,
              word: str("word", true).toLowerCase(),
              meaning: str("meaning"),
              sentence: str("sentence"),
              phonetic: str("phonetic"),
              known: false,
              nextReviewAt: null,
              intervalDays: 0,
              easeFactor: 2.5,
              repetitions: 0,
            }),
          );
      }
    if (req.method === "PATCH" && id)
      switch (key) {
        case "books": {
          const patch: Partial<Book> = {};
          if ("status" in p) patch.status = choice("status", statuses);
          if ("topic" in p) {
            patch.topic = str("topic");
            if (patch.topic && !(await db.topics.get(patch.topic)))
              throw Error("领域不存在");
          }
          if ("chapter" in p) {
            if (
              !Number.isSafeInteger(p.chapter) ||
              p.chapter < 0 ||
              ![p.ratio, p.progress].every(
                (x) => Number.isFinite(x) && x >= 0 && x <= 1,
              )
            )
              throw Error("进度无效");
            Object.assign(patch, {
              chapter: p.chapter,
              ratio: p.ratio,
              progress: p.progress,
              updated: Date.now(),
            });
          }
          return json(await db.books.update(id, patch));
        }
        case "notes":
          return json(
            await db.notes.update(id, {
              body: str("body", true),
              kind: str("kind", true),
            }),
          );
        case "vocab": {
          const row = await db.vocab.get(id);
          if (!row) break;
          const known = p.known === true;
          return json(
            await db.vocab.update(id, {
              known,
              repetitions: known ? row.repetitions + 1 : 0,
            }),
          );
        }
      }
    return json(null, 405);
  } catch (e) {
    return json(
      {
        error:
          e instanceof Error && /[一-鿿]/.test(e.message)
            ? e.message
            : "操作失败，请检查文件或重试",
      },
      400,
    );
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
