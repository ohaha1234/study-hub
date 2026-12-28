import fs from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
export const root = fileURLToPath(new URL("../../", import.meta.url));
export const dry = process.argv.includes("--dry-run");
export const home =
  process.env.STUDY_HUB_HOME || join(homedir(), ".study-hub-pipeline");
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
export const hash = (s) => createHash("sha256").update(s).digest("hex");
export const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
export function write(p, s) {
  fs.mkdirSync(dirname(p), { recursive: true });
  const temp = p + "." + randomUUID();
  try {
    fs.writeFileSync(temp, s, { flag: "wx", mode: 0o600 });
    fs.renameSync(temp, p);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}
export function save(path, data, beforeWrite) {
  const s = JSON.stringify(data, null, 2) + "\n";
  privacy(s);
  if (
    Buffer.byteLength(s) > 600000 ||
    (path === "data/digests.json" && Buffer.byteLength(s) >= 500000)
  )
    throw Error("size limit");
  if (!dry) {
    beforeWrite?.();
    write(path, s);
  }
}
export function privacy(s) {
  let text = s
    .normalize("NFKC")
    .replace(/\\u([a-f0-9]{4})/gi, (_, h) =>
      String.fromCharCode(parseInt(h, 16)),
    );
  try {
    text = decodeURIComponent(text);
  } catch {}
  if (
    /cost[_ -]?basis|quantity|grams[_ -]?held|unitCost|holdings?["']?\s*:|portfolio["']?\s*:|account(?:[_ -]?(?:id|name|number|no))?["']?\s*[:=]|持仓|账号|账户|银行卡|券商号|密钥|密码|password|api[_ -]?key|secret["']*\s*[:=]|(?:access|refresh|auth)?[_ -]?token["']?\s*[:=]|\btoken\b|\b(?:access|refresh|auth)[_ -]?token\b|bearer\s+\S+|\bsk-[a-z0-9_-]{12,}|gh[pousr]_\w{12,}|github_pat_|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\w+_)?(?:dwf|dwd|ods|dws|ads|dm|hive|internal|prod)(?:_\w+)?\.\w+|\b(?:\d[ -]?){16,19}\b/i.test(
      text,
    )
  )
    throw Error("privacy gate");
}
export function brief(
  cards,
  dir = join(homedir(), "SecondBrain/00_Inbox/自动简报"),
  date = today(),
) {
  const path = join(dir, date + "-studyhub-digest.md");
  const entries = cards.map((c) => {
    const body = [
      "## " + c.episodeTitle,
      c.coreTakeaway,
      ...c.takeaways.map((x) => "- " + x),
      c.url,
    ].join("\n");
    privacy(body);
    return "<!-- studyhub:" + hash(c.url) + " -->\n" + body + "\n";
  });
  fs.mkdirSync(dir, { recursive: true });
  if (fs.lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
    throw Error("note symlink");
  const old = fs.existsSync(path) ? fs.readFileSync(path, "utf8") : "";
  const add = entries.filter(
    (x, i) => !old.includes(x.split("\n")[0]) && entries.indexOf(x) === i,
  );
  if (add.length) fs.appendFileSync(path, (old ? "\n" : "") + add.join("\n"));
  return path;
}
export function lock(job, base = home) {
  const dir = join(base, "locks"),
    path = join(dir, job + ".lock");
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path + "." + randomUUID(),
    owner = process.pid + " " + randomUUID();
  fs.writeFileSync(tmp, owner);
  try {
    for (;;) {
      try {
        fs.linkSync(tmp, path);
        return () => {
          if (fs.existsSync(path) && fs.readFileSync(path, "utf8") === owner)
            fs.unlinkSync(path);
        };
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
      }
      let old;
      try {
        old = fs.readFileSync(path, "utf8");
      } catch (e) {
        if (e.code === "ENOENT") continue;
        throw e;
      }
      const pid = parseInt(old);
      if (pid > 0)
        try {
          process.kill(pid, 0);
          return null;
        } catch (e) {
          if (e.code !== "ESRCH") return null;
        }
      try {
        if (fs.readFileSync(path, "utf8") === old) fs.unlinkSync(path);
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
      }
    }
  } finally {
    fs.unlinkSync(tmp);
  }
}
export function log(s, important = false) {
  fs.mkdirSync(join(home, "logs"), { recursive: true });
  fs.appendFileSync(
    join(home, "logs", today() + ".log"),
    new Date().toISOString() + " " + s + "\n",
  );
  console.log(s);
  if (important && !dry)
    spawnSync("osascript", [
      "-e",
      "display notification " + JSON.stringify(s) + ' with title "Study Hub"',
    ]);
}
export async function run(meta, job, fn) {
  if (fileURLToPath(meta.url) !== process.argv[1]) return;
  process.chdir(root);
  const release = lock(job);
  if (!release) return log(job + " already running");
  try {
    let unlock;
    for (let i = 0; i < 600 && !unlock; i++) {
      unlock = lock("workspace");
      if (!unlock) await new Promise((r) => setTimeout(r, 1000));
    }
    if (!unlock) throw Error("workspace busy");
    try {
      let publishing = false;
      const p = join(home, "state.json"),
        state = fs.existsSync(p) ? read(p) : {},
        local = (state[job] ??= {});
      const persist = () => {
        if (!dry) write(p, JSON.stringify(state));
      };
      try {
        await fn(local);
        persist();
        if (process.argv.includes("--publish") && !dry) {
          publishing = true;
          const { publish } = await import("./publish.mjs");
          await publish();
        }
        local.failures = 0;
        persist();
        log(job + " OK" + (dry ? " dry-run" : ""));
      } catch (e) {
        local.failures = (local.failures || 0) + 1;
        persist();
        const reason = String(e.message).split("\n")[0].slice(0, 130);
        const safe = /^[a-zA-Z0-9 .%()_>=-]+$/.test(reason) ? reason : e.name;
        log(
          job + " failed " + local.failures + " " + safe,
          local.failures === 2 ||
            ["market", "publish", "guard"].includes(job) ||
            publishing,
        );
        throw e;
      }
    } finally {
      unlock();
    }
  } finally {
    release();
  }
}
export const command = (file, args, opts = {}) =>
  execFileSync(file, args, {
    encoding: "utf8",
    maxBuffer: 16000000,
    timeout: 300000,
    ...opts,
  });
export async function get(url) {
  const u = new URL(url);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !/[a-z]\.[a-z]+$/i.test(u.hostname) ||
    /\.(local|internal|localhost)$/.test(u.hostname)
  )
    throw Error("invalid public URL");
  const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error(u.hostname + " HTTP " + r.status);
  let size = 0,
    chunks = [];
  for await (const chunk of r.body) {
    if ((size += chunk.length) > 25000000) throw Error("response too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}
