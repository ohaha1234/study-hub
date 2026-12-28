import JSZip from "jszip";

import type { Chapter } from "./models";
export async function parseBook(bytes: ArrayBuffer, extractCover = false) {
  const zip = await JSZip.loadAsync(bytes);
  let remaining = 40 * 1024 * 1024;
  async function read(path: string) {
    const file = zip.file(path);
    if (!file) return "";
    const text = await file.async("string");
    remaining -= text.length;
    if (remaining < 0) throw Error("解压文本过大");
    return text.replace(/(<\/?)[\w-]+:/g, "$1");
  }
  const xml = async (name: string) =>
    new DOMParser().parseFromString(await read(name), "application/xml");
  const container = await xml("META-INF/container.xml");
  const path =
    container.querySelector("rootfile")?.getAttribute("full-path") || "";
  const opf = await xml(path);
  const resolve = (base: string, href: string) =>
    decodeURIComponent(
      new URL(href, "https://epub.invalid/" + base).pathname.slice(1),
    );
  const items = new Map<string, string>(),
    labels = new Map<string, string>();
  let nav = "";
  opf.querySelectorAll("manifest item").forEach((el) => {
    const url = resolve(path, el.getAttribute("href") || "");
    items.set(el.id, url);
    if (
      el.getAttribute("properties")?.includes("nav") ||
      (!nav && url.endsWith(".ncx"))
    )
      nav = url;
  });
  // Use an inert template. No embedded images or scripts are loaded.
  async function body(url: string) {
    const node = document.createElement("template");
    node.innerHTML = await read(url);
    return node.content;
  }
  if (nav)
    (await body(nav))
      .querySelectorAll("nav a,navpoint content")
      .forEach((a) => {
        const url = resolve(
          nav,
          a.getAttribute("href") || a.getAttribute("src") || "",
        );
        if (!labels.has(url))
          labels.set(
            url,
            (
              a.textContent ||
              a.parentElement?.querySelector("navlabel")?.textContent ||
              ""
            ).trim(),
          );
      });
  const chapters: Chapter[] = [];
  for (const el of opf.querySelectorAll("spine itemref")) {
    const url = items.get(el.getAttribute("idref")!);
    if (!url || url === nav) continue;
    const doc = await body(url);
    doc
      .querySelectorAll("script,style,nav,svg,title")
      .forEach((x) => x.remove());
    const heading = doc.querySelector("h1,h2,h3");
    const name =
      labels.get(url) ||
      heading?.textContent?.trim() ||
      "第 " + (chapters.length + 1) + " 节";
    if (heading?.textContent?.trim() === name) heading.remove();
    doc
      .querySelectorAll("br,p,div,h1,h2,h3,h4,li,section,tr,blockquote")
      .forEach((x) => x.append("\n"));
    const paragraphs = (doc.textContent || "")
      .split(/\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    // Bound the number of interactive words mounted at once for long single-file books.
    let part: string[] = [],
      size = 0,
      n = 1;
    function flush() {
      if (part.length)
        chapters.push({
          name: n === 1 ? name : name + " · " + n,
          paragraphs: part,
        });
      n++;
      part = [];
      size = 0;
    }
    for (const paragraph of paragraphs) {
      for (let i = 0; i < paragraph.length;) {
        let end = Math.min(i + 14000, paragraph.length);
        if (end < paragraph.length) {
          const space = paragraph.lastIndexOf(" ", end);
          if (space > i + 10000) end = space;
        }
        if (size + end - i > 16000) flush();
        part.push(paragraph.slice(i, end));
        size += end - i;
        i = end;
      }
    }
    flush();
  }
  if (!chapters.length) throw Error("没有可读正文");
  async function cover() {
    const meta = opf
      .querySelector('meta[name="cover"]')
      ?.getAttribute("content");
    const item =
      opf.querySelector('item[properties~="cover-image"]') ||
      Array.from(opf.querySelectorAll("manifest item")).find(
        (x) => x.id === meta || (!meta && x.id === "cover"),
      );
    const mime = item?.getAttribute("media-type") || "";
    if (!item || !/^image\/(jpeg|png|webp|gif)$/i.test(mime)) return;
    const file = zip.file(items.get(item.id)!);
    if (file)
      return new Blob([await file.async("arraybuffer")], { type: mime });
  }
  return {
    cover: extractCover ? await cover().catch(() => undefined) : undefined,
    title: opf.querySelector("metadata title")?.textContent?.trim(),
    author: opf.querySelector("metadata creator")?.textContent?.trim(),
    chapters,
  };
}
