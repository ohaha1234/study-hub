import JSZip from "jszip";
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import assert from "node:assert/strict";
await mkdir(".tmp", { recursive: true });
function samplePdf() {
  const stream = "BT /F1 18 Tf 40 620 Td (delivery van delivery road) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 700] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  ];
  let pdf = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((obj, i) => {
    xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  });
  return Buffer.from(
    pdf +
      xref +
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
      pdf.length +
      "\n%%EOF",
  );
}
const prefix = process.env.NEXT_PUBLIC_BASE_PATH || "";
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (!path.startsWith(prefix + "/")) throw Error();
    path = resolve(
      "out",
      "." +
        path.slice(prefix.length) +
        (path.endsWith("/") ? "index.html" : ""),
    );
    if (!path.startsWith(resolve("out") + "/")) throw Error();
    const content = await readFile(path);
    res.setHeader(
      "Content-Type",
      {
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".txt": "text/plain",
        ".css": "text/css",
        ".json": "application/json",
        ".html": "text/html",
        ".png": "image/png",
      }[extname(path)] || "application/octet-stream",
    );
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + prefix;
let browser;
try {
  browser = await chromium.launch({
    args: ["--disable-background-networking"],
  });
  for (const width of [1440, 390]) {
    const mobile = width === 390,
      height = mobile ? 844 : 900;
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage(),
      errors = [];
    page.setDefaultTimeout(5500);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const loc = (s) => page.locator(s),
      btn = (name) => page.getByRole("button", { name, exact: true }).first(),
      click = (name) => btn(name).click();
    async function shot(label) {
      await page.waitForTimeout(270);
      const over = await page.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll("dialog[open],.paper,main"),
        ]
          .filter((x) => x.scrollWidth > x.clientWidth + 1)
          .map((x) => [x.tagName, x.scrollWidth, x.clientWidth]),
      );
      assert.deepEqual(over, [], label + JSON.stringify(over));
      await page.screenshot({
        path: ".tmp/v6-verify/" + width + "-" + label + ".png",
      });
      console.log(width, label);
    }
    await page.goto(base + "/");
    await loc(".domain").first().waitFor();
    await shot("home");
    await loc(".wishlist").click();
    await page.getByLabel("类型", { exact: true }).selectOption("书籍");
    await page.getByPlaceholder("标题（必填）").fill("The Living Mountain");
    await page.getByPlaceholder(/季集/).fill("Nan Shepherd");
    await click("加入预约单");
    await click("待准备 ↻");
    await click("一键复制预约单给助手");
    assert.match(
      await page.evaluate(() => navigator.clipboard.readText()),
      /已就绪/,
    );
    await shot("wishes");
    await page.goto(base + "/books/");
    await loc(".book").first().waitFor();
    const zip = await JSZip.loadAsync(
      await readFile("public/sample/signals.epub"),
    );
    const opf = await zip.file("book.opf").async("string");
    const files = [];
    for (const title of [
      "Field Notes",
      "A Long Way Home",
      "The Living Mountain",
      "Test Edition",
    ]) {
      zip.file("book.opf", opf.replace("Signals of Change", title));
      files.push({
        name: title + ".epub",
        mimeType: "application/epub+zip",
        buffer: await zip.generateAsync({ type: "nodebuffer" }),
      });
    }
    await loc("input[type=file]").setInputFiles([...files, files[0]]);
    await page.getByText(/已导入 4 本，重复 1 本/).waitFor();
    await shot("books");
    await page.getByRole("heading", { name: "Signals of Change" }).click();
    const heading = loc(".paper h2");
    await heading.click();
    await loc(".reader.quiet").waitFor();
    await shot("fullscreen");
    await heading.click();
    await click("Aa");
    for (const [label, name, color] of [
      ["纯白", "light", "255, 255, 255"],
      ["暖米", "warm", "245, 239, 226"],
      ["护眼绿", "green", "227, 237, 205"],
      ["纯黑", "dark", "0, 0, 0"],
    ]) {
      await click(label);
      assert.equal(
        await loc(".reader").evaluate(
          (el) => getComputedStyle(el).backgroundColor,
        ),
        "rgb(" + color + ")",
      );
      await shot(name);
    }
    await click("宽");
    await click("2.1");
    await click("关闭");
    const select = async (word) =>
      loc(".paper .term")
        .filter({ hasText: new RegExp("^" + word + "$", "i") })
        .first()
        .evaluate((el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          const s = window.getSelection();
          s.removeAllRanges();
          s.addRange(r);
        });
    if (!mobile) {
      const box = await btn("delivery").boundingBox();
      await page.mouse.move(box.x + 1, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, {
        steps: 12,
      });
      await page.mouse.up();
      assert.equal(
        await page.evaluate(() => getSelection().toString()),
        "delivery",
      );
    } else await select("delivery");
    await shot("selection");
    await click("划线 · 薄荷绿");
    const mark = loc("mark[data-note]").first();
    await mark.waitFor();
    await page.reload();
    await mark.waitFor();
    assert.equal(await mark.textContent(), "delivery");
    assert.equal(
      await loc(".reader.dark article").evaluate((x) => x.style.maxWidth),
      "610px",
    );
    await shot("highlight");
    await mark.click();
    await click("查词 / 复习 · delivery");
    await click("加入复习曲线");
    await click("autonomous");
    await click("我认识");
    const db = await page.evaluate(
      () => JSON.parse(localStorage.getItem("study-hub:learning:1")).data,
    );
    assert.ok(db.contents.some((c) => c.word === "autonomous" && c.known));
    assert.ok(
      db.cards.some((c) =>
        db.contents.some(
          (w) => w.id === c.contentId && w.word === "delivery" && !w.known,
        ),
      ),
    );
    await mark.click();
    await loc("dialog textarea").fill("Pay attention to the context.");
    await click("保存");
    await click("笔记");
    await page.getByText("Pay attention to the context.").waitFor();
    await shot("notes");
    await click("关闭");
    const slider = loc("footer input");
    const bounds = await slider.boundingBox();
    await page.mouse.move(bounds.x + 6, bounds.y + 12);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.8, bounds.y + 12, {
      steps: 6,
    });
    await shot("preview");
    await page.mouse.up();
    await page.waitForTimeout(500);
    await page.reload();
    await heading.waitFor();
    assert.notEqual(await heading.textContent(), "Reading the Road");
    await click("笔记");
    await loc(".entry button").first().click();
    await mark.waitFor();
    await page.goto(base + "/books/");
    await loc(".book").first().waitFor();
    zip.file(
      "book.opf",
      opf
        .replace("Signals of Change", "With cover")
        .replace(
          "<manifest>",
          '<manifest><item id="cover" properties="cover-image" href="cover.png" media-type="image/png"/>',
        ),
    );
    zip.file("cover.png", await readFile("public/icon.png"));
    await loc("input[type=file]").setInputFiles([
      {
        name: "cover.epub",
        mimeType: "application/epub+zip",
        buffer: await zip.generateAsync({ type: "nodebuffer" }),
      },
      {
        name: "Repeated words.pdf",
        mimeType: "application/pdf",
        buffer: samplePdf(),
      },
    ]);
    await loc(".actual").waitFor();
    assert.ok(
      await loc(".actual").evaluate(
        (img) => img.src.startsWith("blob:") && img.naturalWidth > 0,
      ),
    );
    await page.getByRole("heading", { name: "Repeated words" }).click();
    await loc("canvas").waitFor();
    await click("文字流");
    const repeated = loc(".paper .term").filter({ hasText: /^delivery$/ });
    await repeated.nth(1).evaluate((el) => {
      const s = window.getSelection(),
        r = document.createRange();
      r.selectNodeContents(el);
      s.removeAllRanges();
      s.addRange(r);
    });
    await click("写批注");
    await loc("dialog textarea").fill("second occurrence");
    await click("保存");
    await mark.waitFor();
    await page.reload();
    await mark.waitFor();
    assert.equal(await repeated.first().locator("mark").count(), 0);
    assert.equal(await repeated.nth(1).locator("mark").count(), 1);
    await shot("pdf");
    assert.match(await loc(".reader footer small").innerText(), /全书 0%/);
    await click("读完");
    await page.waitForTimeout(300);
    await page.reload();
    await mark.waitFor();
    assert.match(
      await loc(".reader footer small").innerText(),
      /约剩 0 分钟.*100%/,
    );
    await click("原页");
    await loc("canvas").waitFor();
    await page.goto(base + "/podcasts/?tab=culture");
    await loc(".scene").first().waitFor();
    for (let i = 1; i <= 6; i++) {
      await click("S01E0" + i);
      await page.waitForFunction(
        (i) =>
          document
            .querySelector(".showtitle p")
            ?.textContent.includes("S01E0" + i),
        i,
      );
      assert.equal(await loc(".scene").count(), i === 1 ? 10 : 6);
      await shot("S01E0" + i);
      if (i === 1) {
        await loc(".essay textarea").fill("episode one");
        await click("保存本集笔记");
        await loc(".toast").waitFor({ state: "hidden" });
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      if (i === 2) {
        assert.equal(await loc(".essay textarea").inputValue(), "");
        await loc(".shift .primary").first().click();
        await loc(".shift .primary:disabled").waitFor();
        await page.evaluate(() => window.scrollTo(0, 0));
      }
    }
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem("study-hub:note:The Rehearsal · S01E01"),
      ),
      "episode one",
    );
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await browser?.close();
  server.close();
}
