import fs from "node:fs";
import { command, run, read, hash, save, dry, privacy } from "./common.mjs";
await run(import.meta, "audio", (state) => {
  const path = "data/kyh-stories.json",
    data = read(path);
  privacy(JSON.stringify(data));
  const voices = command("say", ["-v", "?"])
    .split("\n")
    .filter((v) => /\szh_CN\s/.test(v))
    .map((v) => v.split(/\s+zh_CN/)[0]);
  const voice =
    voices.find((v) => /Enhanced|Premium|增强|优质/i.test(v)) ||
    voices.find((v) => v === "Tingting") ||
    voices[0];
  if (!voice) throw Error("No Mandarin voice");
  fs.mkdirSync(".tmp", { recursive: true });
  const dir = fs.mkdtempSync(".tmp/kyh-"),
    done = {};
  try {
    for (const e of data.episodes) {
      if (!/^[\w-]+$/.test(e.id)) throw Error("invalid episode");
      const url = "/audio/kyh/" + e.id + ".m4a",
        dest = "public" + url;
      const script = e.sections.map((s) => s.listenScript).join("\n"),
        key = hash(voice + script);
      if (state[e.id] === key && fs.existsSync(dest) && e.audioUrl === url)
        continue;
      const raw = dir + "/speech.aiff",
        out = dir + "/" + e.id + ".m4a";
      command("say", ["-v", voice, "-o", raw, "-f", "-"], { input: script });
      command("afconvert", [
        "-f",
        "m4af",
        "-d",
        "aac@44100",
        "-b",
        "64000",
        "-c",
        "1",
        raw,
        out,
      ]);
      const info = command("afinfo", [out]),
        size = fs.statSync(out).size;
      console.log(voice, dest, size, info);
      if (
        size >= 8000000 ||
        !info.includes("1 ch") ||
        !(Number(info.match(/duration:\s*([\d.]+)/)?.[1]) > script.length / 12)
      )
        throw Error("invalid audio");
      e.audioUrl = url;
      done[e.id] = key;
    }
    if (!dry && Object.keys(done).length) {
      fs.mkdirSync("public/audio/kyh", { recursive: true });
      for (const id of Object.keys(done))
        fs.renameSync(
          dir + "/" + id + ".m4a",
          "public/audio/kyh/" + id + ".m4a",
        );
      save(path, data);
      Object.assign(state, done);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
