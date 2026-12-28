import JSZip from "jszip";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import assert from "node:assert/strict";
await mkdir(".tmp", { recursive: true });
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
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text() + " " + m.location().url);
  });
  const routes = {
    "": "今日待复习",
    "podcasts/": "导入新播客",
    "listen/?id=lex-438": "逐句精听",
    "briefings/": "今日点菜",
    "books/": "Signals of Change",
    "read/?id=signals": "CHAPTER",
    "topic/?id=autonomous-driving": "关联书籍",
    "feedback/": "反馈记录",
    "vocab/": "开始今日复习",
  };
  const click = (text) =>
    page.getByRole("button", { name: text }).first().click();
  for (const [route, text] of Object.entries(routes)) {
    const r = await page.goto(base + "/" + route);
    assert.equal(r.status(), 200);
    await page
      .locator("main")
      .getByText(text, { exact: false })
      .first()
      .waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      390,
      route,
    );
    console.log(route || "/", r.status());
    if (route.startsWith("listen/")) {
      await page.locator(".singing").waitFor();
      await page.screenshot({ path: ".tmp/v4_listen_mobile.png" });
      await click("播放倍速");
      await page.getByText("1.25×").first().waitFor();
      await page.locator(".chapters button").nth(1).click();
      await page.locator(".singing").getByLabel("播放第6句").waitFor();
      await click("前进 15 秒");
      assert.notEqual(await page.locator(".singing>button").innerText(), "06");
      await page
        .locator(".lyrics .term")
        .filter({ hasText: /^delivery$/i })
        .first()
        .click();
      await page.locator(".lexeme").waitFor();
      await click("关闭");
    }
    if (route === "podcasts/")
      await page.screenshot({ path: ".tmp/v4_podcast_stream.png" });
    if (!route) {
      await page.locator(".domain").nth(3).waitFor();
      assert.equal(await page.locator("nav a").count(), 5);
      await page.screenshot({ path: ".tmp/v4_home_light.png" });
      await click("切换暗黑模式");
      await page.reload();
      await page.locator("html[data-theme=dark] .domain").nth(3).waitFor();
      await page.screenshot({ path: ".tmp/v4_home_dark.png" });
      await click("切换浅色模式");
      await click(/行为经济学/);
      await page.locator(".domain").nth(4).waitFor();
      await page.locator(".domain").first().click();
      await page.locator(".choice").first().click();
      await click("生成专属音频简报");
      await page.getByRole("heading", { name: /今日简报/ }).waitFor();
      await click("立即播放");
      const player = await page.locator(".mini").boundingBox();
      const nav = await page.locator("nav").boundingBox();
      assert(player.y + player.height <= nav.y);
      await page.goto(base + "/topic/?id=health-insurance");
      await click("我的音频简报");
      await page.getByText(/生成第一份简报/).waitFor();
      assert.equal(
        await page.getByRole("heading", { name: /今日简报/ }).count(),
        0,
      );
    }
  }
  await click("开始今日复习");
  await page.getByPlaceholder("写下含义", { exact: false }).fill("遮挡");
  await click("显示答案");
  await click(/Good/);
  await click("撤销上一题");
  await page.locator("main h1").getByText("occlusion").waitFor();
  await click("想不起来");
  assert(await page.getByRole("button", { name: /Easy/ }).isDisabled());
  await click(/Again/);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  for (const route of [
    "",
    "read/?id=signals",
    "listen/?id=lex-438",
    "vocab/",
  ]) {
    const r = await page.goto(base + "/" + route);
    assert.equal(r.status(), 200);
    await page
      .locator("main")
      .getByText(routes[route], { exact: false })
      .first()
      .waitFor();
  }
  await page.getByText("已用 1 / 20", { exact: false }).waitFor();
  await click("策略设置");
  const downloadPromise = page.waitForEvent("download");
  await click("导出 JSON");
  const file = await downloadPromise;
  await page
    .locator("dialog input[type=file]")
    .setInputFiles(await file.path());
  await click("确认恢复");
  await page.getByText("已恢复，原库副本已保留").waitFor();
  await page.goto(base + "/books/");
  const zip = await JSZip.loadAsync(
    await readFile("public/sample/signals.epub"),
  );
  zip.file(
    "book.opf",
    (await zip.file("book.opf").async("string")).replace(
      "Signals of Change",
      "Test Edition",
    ),
  );
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  await page.locator("input[type=file]").setInputFiles(
    ["one.epub", "renamed.epub"].map((name) => ({
      name,
      mimeType: "application/epub+zip",
      buffer,
    })),
  );
  await page.getByText(/已导入 1 本，重复 1 本/).waitFor();
  await page.getByRole("heading", { name: "Test Edition" }).click();
  await page.getByText("Reading the Road", { exact: true }).first().waitFor();
  await page.reload();
  await click(/^autonomous$/i);
  assert.match(await page.locator("dialog textarea").inputValue(), /自主的/);
  await click("加入复习曲线");
  await click("提意见");
  await page.locator("dialog textarea").fill("offline feedback");
  await click("提交反馈");
  await page.goto(base + "/feedback/");
  await page.getByText("offline feedback").waitFor();
  assert.match(
    await page
      .getByText("发到 GitHub Issue", { exact: false })
      .getAttribute("href"),
    /issues\/new.*offline\+feedback/,
  );
  await page.goto(base + "/briefings/");
  await page.locator(".choice").first().click();
  await click("生成专属音频简报");
  await page
    .getByRole("heading", { name: /今日简报/ })
    .first()
    .waitFor();
  console.log(
    "Backup UI, offline EPUB import/dedup, dictionary, feedback, briefing OK",
  );
  // Silent MPEG-1 Layer III frames, 128 kbit/s at 44.1 kHz.
  const frame = Buffer.alloc(417);
  frame.writeUInt32BE(0xfffb9000);
  const silence = Buffer.concat(Array(2300).fill(frame));
  await page.goto(base + "/podcasts/");
  await click("导入新播客");
  await page.locator("dialog input[name=title]").fill("Audio test");
  await page
    .locator("dialog input[type=file]")
    .setInputFiles({
      name: "silent.mp3",
      mimeType: "audio/mpeg",
      buffer: silence,
    });
  await page
    .locator("dialog textarea")
    .fill(
      "[00:00] First line.\n[00:15] Second line.\n[00:30] Third line.\n[00:45] Fourth line.",
    );
  await click(/^导入$/);
  await page.locator(".times").getByText("1:00", { exact: true }).waitFor();
  await click("播放Audio test");
  await page.waitForFunction(
    () => document.querySelector("audio").currentTime > 0,
  );
  await click("前进 15 秒");
  await page.locator(".singing").getByLabel("播放第2句").waitFor();
  await click("后退 15 秒");
  await page.locator(".singing").getByLabel("播放第1句").waitFor();
  const bar = await page.locator("input[type=range]").boundingBox();
  await page.mouse.move(bar.x + 5, bar.y + 22);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width * 0.61, bar.y + 22, { steps: 6 });
  await page.mouse.up();
  await page.locator(".singing").getByLabel("播放第3句").waitFor();
  await click("暂停Audio test");
  await page.reload();
  await page.locator(".singing").getByLabel("播放第3句").waitFor();
  await click("单句循环");
  assert.equal(
    await page.getByLabel("单句循环").first().getAttribute("aria-pressed"),
    "true",
  );
  console.log("Offline MP3 seek, drag, resume and repeat OK");
  assert.deepEqual(errors, []);
  console.log("Offline reload, grade, undo and persistence OK");
} finally {
  await browser?.close();
  server.close();
}
