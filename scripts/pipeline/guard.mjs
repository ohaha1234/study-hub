import fs from "node:fs";
import { command, privacy, read, run } from "./common.mjs";
export const allowed = (p) =>
  /^(?:data\/(?:digests|industry-radar|kyh-stories|market-gold)\.json|public\/audio\/kyh\/[\w-]+\.m4a)$/.test(
    p,
  );
export function whitelist(paths) {
  if (paths.some((p) => !allowed(p))) throw Error("outside publish whitelist");
}
export function guard() {
  for (const name of fs
    .readdirSync("data")
    .filter((n) => n.endsWith(".json"))) {
    const path = "data/" + name,
      stat = fs.lstatSync(path);
    if (
      !stat.isFile() ||
      stat.size > 600000 ||
      (name === "digests.json" && stat.size >= 500000)
    )
      throw Error("invalid JSON size or path");
    privacy(fs.readFileSync(path, "utf8"));
    privacy(JSON.stringify(read(path)));
  }
  const dir = "public/audio/kyh";
  const expected = new Set();
  for (const e of read("data/kyh-stories.json").episodes) {
    if (!e.audioUrl) continue;
    if (e.audioUrl !== "/audio/kyh/" + e.id + ".m4a")
      throw Error("unexpected audioUrl");
    whitelist(["public" + e.audioUrl]);
    expected.add(e.id + ".m4a");
  }
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!name.endsWith(".m4a")) continue;
    const path = dir + "/" + name,
      stat = fs.lstatSync(path);
    if (
      !expected.delete(name) ||
      !stat.isFile() ||
      stat.size >= 8000000 ||
      fs.readFileSync(path).toString("ascii", 4, 8) !== "ftyp"
    )
      throw Error("invalid audio");
    if (process.platform === "darwin") {
      const info = command("afinfo", [path]);
      const rate = Number(info.match(/bit rate:\s*(\d+)/)?.[1]);
      if (
        !/1 ch,\s+\d+ Hz, aac/.test(info) ||
        !(rate >= 56000 && rate <= 72000) ||
        !(Number(info.match(/duration:\s*([\d.]+)/)?.[1]) > 0)
      )
        throw Error("expected mono AAC at 64 kbps");
    }
  }
  if (expected.size) throw Error("missing audio");
  command(process.execPath, ["scripts/test-v7.mjs"], { stdio: "inherit" });
}
await run(import.meta, "guard", guard);
