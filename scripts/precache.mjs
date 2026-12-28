import fs from "node:fs";
import { createHash } from "node:crypto";
// Next 15 can leave prerendered App Router pages in .next after a path change.
// Require both the HTML and the RSC payload before building an offline cache.
const routes = [
  "",
  "radar",
  "invest",
  "books",
  "read",
  "podcasts",
  "listen",
  "topic",
  "briefings",
  "feedback",
  "vocab",
];
for (const route of routes) {
  const dir = route ? "out/" + route : "out";
  fs.mkdirSync(dir, { recursive: true });
  for (const [ext, src] of [
    ["html", "html"],
    ["txt", "rsc"],
  ]) {
    const dest = dir + "/index." + ext;
    if (!fs.existsSync(dest))
      fs.copyFileSync(
        ".next/server/app/" + (route || "index") + "." + src,
        dest,
      );
    if (!fs.statSync(dest).size) throw Error("Empty static file: " + dest);
  }
}
const files = fs
  .readdirSync("out", { recursive: true })
  .filter(
    (p) =>
      p !== "sw.js" && fs.statSync("out/" + p).isFile() && !p.endsWith(".map"),
  );
const sw = fs.readFileSync("public/sw.js", "utf8");
const hash = createHash("sha256").update(sw);
for (const path of files)
  hash.update(path).update(fs.readFileSync("out/" + path));
fs.writeFileSync(
  "out/sw.js",
  sw
    .replace("/*FILES*/ []", JSON.stringify(files))
    .replace("/*VERSION*/", hash.digest("hex").slice(0, 16)),
);
console.log(files.length, "offline assets");
for (const { audioUrl } of JSON.parse(
  fs.readFileSync("data/kyh-stories.json", "utf8"),
).episodes) {
  if (audioUrl?.startsWith("/") && !files.includes(audioUrl.slice(1)))
    throw Error("Missing KYH export");
}
