import fs from "node:fs";
import { allowed, whitelist, guard } from "./guard.mjs";
import { command, run, dry, log, hash, home, write } from "./common.mjs";
const git = (...args) => command("git", args);
const paths = (...args) =>
  git(...args, "-z")
    .split("\0")
    .filter(Boolean);
const changed = () =>
  [
    ...new Set([
      ...paths("diff", "--no-renames", "--name-only", "HEAD"),
      ...paths("ls-files", "--others", "--exclude-standard"),
    ]),
  ].sort();
function clean(head) {
  if (
    git("branch", "--show-current").trim() !== "main" ||
    git("rev-parse", "HEAD") !== head ||
    git("rev-parse", "origin/main") !== head ||
    paths("diff", "--cached", "--name-only").length
  )
    throw Error("review branch, index or unpublished commits");
  whitelist(changed());
}
export async function publish() {
  const files = changed().filter(allowed),
    pending = home + "/pending-push";
  const head = git("rev-parse", "HEAD");
  const retry = fs.existsSync(pending);
  if (!files.length && !retry && !dry) return log("no data changes");
  if (!dry && !retry) clean(head);
  whitelist(files);
  const snapshot = () =>
    JSON.stringify(
      changed()
        .filter(allowed)
        .map((p) => [p, hash(fs.readFileSync(p))]),
    );
  const before = snapshot();
  if (dry && changed().some((p) => !allowed(p)))
    log(
      "dry-run excludes other edits; live publishing requires a clean code tree",
    );
  guard();
  for (const script of ["test-learning", "test-v7", "test-v7-pipeline"])
    command(process.execPath, ["scripts/" + script + ".mjs"], {
      stdio: "inherit",
    });
  command(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
    stdio: "inherit",
  });
  command(process.execPath, ["scripts/precache.mjs"], { stdio: "inherit" });
  if (before !== snapshot()) throw Error("data changed during validation");
  if (dry) return log("dry-run " + files.join(" "));
  if (retry) {
    if (
      fs.readFileSync(pending, "utf8") !== head ||
      git("branch", "--show-current").trim() !== "main" ||
      changed().length
    )
      throw Error("review pending push");
    whitelist(paths("diff", "--no-renames", "--name-only", "HEAD^", "HEAD"));
  } else {
    clean(head);
    git("add", "--", ...files);
    const staged = paths(
      "diff",
      "--cached",
      "--name-only",
      "--no-renames",
    ).sort();
    whitelist(staged);
    if (
      JSON.stringify(
        staged.map((p) => [
          p,
          hash(command("git", ["show", ":" + p], { encoding: null })),
        ]),
      ) !== before
    )
      throw Error("staged content changed");
    log(git("diff", "--cached", "--stat", "--", ...files));
    git(
      "commit",
      "--only",
      "-m",
      "Refresh Study Hub public data",
      "--",
      ...files,
    );
    if (
      JSON.stringify(
        files.map((p) => [
          p,
          hash(command("git", ["show", "HEAD:" + p], { encoding: null })),
        ]),
      ) !== before
    )
      throw Error("commit changed during hooks");
    write(pending, git("rev-parse", "HEAD"));
  }
  const target = fs.readFileSync(pending, "utf8").trim();
  if (git("rev-parse", target + "^") !== git("rev-parse", "origin/main"))
    throw Error("review push ancestry");
  whitelist(paths("diff", "--no-renames", "--name-only", target + "^", target));
  git("push", "origin", target + ":refs/heads/main");
  fs.unlinkSync(pending);
}
await run(import.meta, "publish", publish);
