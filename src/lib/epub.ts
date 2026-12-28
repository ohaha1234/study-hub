import { Readable } from "node:stream";
import JSZip from "jszip";
import { load } from "cheerio";
import { posix } from "node:path";
import type { Chapter } from "./models";
export async function parseBook(bytes: Buffer) {
  const zip = await JSZip.loadAsync(bytes);
  let remaining = 40 * 1024 * 1024;
  async function read(path: string) {
    const file = zip.file(path);
    if (!file) return "";
    const chunks: Buffer[] = [];
    for await (const chunk of new Readable().wrap(file.nodeStream())) {
      remaining -= chunk.length;
      if (remaining < 0) throw Error("解压文本过大");
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks)
      .toString("utf8")
      .replace(/(<\/?)[\w-]+:/g, "$1");
  }
  const container = load(await read("META-INF/container.xml"), { xml: true });
  const path = container("rootfile").first().attr("full-path") || "";
  const opf = load(await read(path), { xml: true });
  const resolve = (base: string, href: string) =>
    posix.join(posix.dirname(base), decodeURIComponent(href.split("#")[0]));
  const items = new Map<string, string>(),
    labels = new Map<string, string>();
  let nav = "";
  opf("manifest item").each((_, el) => {
    const item = opf(el),
      url = resolve(path, item.attr("href") || "");
    items.set(item.attr("id")!, url);
    if (
      item.attr("properties")?.includes("nav") ||
      (!nav && url.endsWith(".ncx"))
    )
      nav = url;
  });
  if (nav) {
    const toc = load(await read(nav));
    toc("nav a, navpoint content").each((_, el) => {
      const a = toc(el),
        url = resolve(nav, a.attr("href") || a.attr("src") || "");
      if (!labels.has(url))
        labels.set(url, (a.text() || a.siblings("navlabel").text()).trim());
    });
  }
  const chapters: Chapter[] = [];
  for (const el of opf("spine itemref").toArray()) {
    const url = items.get(opf(el).attr("idref")!);
    if (!url || url === nav) continue;
    const $ = load(await read(url));
    $("script,style,nav,svg").remove();
    const heading = $("h1,h2,h3").first();
    const name =
      labels.get(url) ||
      heading.text().trim() ||
      $("title").text().trim() ||
      "第 " + (chapters.length + 1) + " 节";
    if (heading.text().trim() === name) heading.remove();
    $("br").replaceWith("\n");
    $("p,div,h1,h2,h3,h4,li,section,tr,blockquote").append("\n");
    const paragraphs = $("body")
      .text()
      .split(/\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (paragraphs.length) chapters.push({ name, paragraphs });
  }
  if (!chapters.length) throw Error("没有可读正文");
  return {
    title: opf("metadata title").first().text().trim(),
    author: opf("metadata creator").first().text().trim(),
    chapters,
  };
}
