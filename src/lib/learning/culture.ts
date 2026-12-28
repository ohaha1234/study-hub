import { add, type Content, type Library } from "./model";
type Scene = NonNullable<Content["culture"]> & {
  id: string;
  word: string;
  meaning: string;
  example: string;
};
export function sceneContent(
  title: string,
  { id, word, meaning, example, ...culture }: Scene,
  photo?: string,
): Content {
  return {
    id: "culture:" + title + ":" + id,
    word,
    meaning,
    example,
    culture,
    ...(photo ? { photo } : {}),
    source: { id: title, title },
    version: 1,
    phonetic: "",
    lang: "en",
    sense: meaning,
  };
}
export function collect(db: Library, c: Content, known = false) {
  const next = structuredClone(db);
  add(next, c);
  next.contents.find((x) => x.id === c.id)!.known = known;
  return next;
}

const lrHeaders =
  "itemtype subtitle translation word lemma pos color worddefinition source language translationlanguage wordtranslit phrasetranslit index videoid videotitle date context machine human prev next audio".split(
    " ",
  );
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[’‘]/g, "'")
    .toLowerCase();
const header = (s: string) => normalize(s).replace(/[ _-]/g, "");
function csv(raw: string) {
  const first = raw.split("\n", 1)[0],
    sep = first.includes("\t")
      ? "\t"
      : first.includes(";") && !first.includes(",")
        ? ";"
        : ",";
  const rows: (string[] | null)[] = [];
  let row: string[] = [],
    field = "",
    quote = false,
    closed = false,
    bad = false;
  for (let i = 0; i <= raw.length; i++) {
    const ch = raw[i] ?? "\n";
    if (quote && i < raw.length) {
      if (ch !== '"') field += ch;
      else if (raw[i + 1] === '"') {
        field += ch;
        i++;
      } else {
        quote = false;
        closed = true;
      }
    } else if (ch === sep || ch === "\n") {
      row.push(field);
      field = "";
      closed = false;
      if (ch === "\n") {
        if (row.length > 1 || row[0].trim() || bad || quote)
          rows.push(bad || quote ? null : row);
        row = [];
        bad = false;
      }
    } else if (ch === '"' && !field && !closed) quote = true;
    else {
      if (closed || ch === '"') bad = true;
      field += ch;
    }
  }
  // Older Reactor files start with item type. Current exports prefix an opaque key.
  const keyed =
    /^(WORD|PHRASE)$/.test(rows[0]?.[1] || "") &&
    !/^(WORD|PHRASE)$/.test(rows[0]?.[0] || "");
  const lr =
    (keyed || /^(WORD|PHRASE)$/.test(rows[0]?.[0] || "")) &&
    sep === "\t" &&
    (rows[0]?.length || 0) >= 8;
  const names = lr
    ? keyed
      ? ["itemkey", ...lrHeaders]
      : lrHeaders
    : rows.shift()?.map(header);
  if (!names) throw Error("缺少表头");
  return rows.map((r) =>
    !r || (!lr && r.length !== names.length)
      ? null
      : Object.fromEntries(r.map((v, i) => [names[i], v])),
  );
}
function value(...args: unknown[]): string {
  for (const a of args) if (typeof a === "string" && a.trim()) return a.trim();
  return "";
}
function convert(input: unknown, file: string, index: number) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const r = Object.fromEntries(
    Object.entries(input).map(([k, v]) => [header(k), v]),
  );
  const p = r.context?.phrase ?? r.phrase,
    ref = p?.reference,
    phrase = r.itemtype === "PHRASE";
  const sentence = value(
    r.subtitle,
    p?.subtitles?.[1],
    r.sentence,
    r.context,
    r.example,
  );
  const word = phrase
    ? sentence
    : value(r.word?.text, r.word, r.phrase, r.expression, r.term, r.lemma);
  const meaning = value(
    r.worddefinition,
    Array.isArray(r.wordtranslationsarr)
      ? r.wordtranslationsarr
          .filter((x: unknown) => typeof x === "string")
          .join(" / ")
      : "",
    r.meaning,
    r.translation,
    r.note,
    phrase && p?.hTranslations?.[1],
    phrase && p?.mTranslations?.[1],
    r.definition,
  );
  if (!word || !meaning) return;
  const title = value(
    r.videotitle,
    ref?.diocoDocName,
    ref?.videoTitle,
    ref?.title,
    r.title,
    r.source,
    ref?.source,
    "本地导入",
  );
  const lang = value(r.langcodeg, r.language, r.lang, "en");
  return {
    word,
    meaning,
    example: sentence,
    sense: value(r.sense, meaning),
    lang: /^(english|en[-_](us|gb|ca))$/i.test(lang) ? "en" : lang,
    source: { id: title, title },
    phonetic: value(r.phonetic),
    audioRef:
      value(
        r.audioclipmediafilename,
        r.audio?.dataURL && file + "#" + value(r.key, String(index)),
        r.audiourl,
        r.audio,
        r.audio?.url,
        p?.audio?.url,
      ) || undefined,
    version: 1,
  };
}
export function preflight(raw: string, name: string, db: Library) {
  raw = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const parsed = /\.json$/i.test(name) ? JSON.parse(raw) : csv(raw);
  const rows: unknown[] = Array.isArray(parsed)
    ? parsed
    : (parsed?.items ?? parsed?.data);
  if (!Array.isArray(rows)) throw Error("需要 JSON 数组");
  const seen = new Map<string, Set<string>>();
  function remember(c: Pick<Content, "lang" | "word" | "sense">) {
    const key = JSON.stringify([normalize(c.lang), normalize(c.word)]);
    const senses = seen.get(key) ?? new Set<string>();
    const sense = normalize(c.sense);
    if (senses.has(sense)) return false;
    senses.add(sense);
    seen.set(key, senses);
    return true;
  }
  db.contents.forEach(remember);
  const fresh: Omit<Content, "id">[] = [],
    bad: number[] = [],
    duplicates: number[] = [],
    multiple = new Set<string>();
  rows.forEach((row, i) => {
    const c = convert(row, name, i + 1);
    if (!c) bad.push(i + 1);
    else if (!remember(c)) duplicates.push(i + 1);
    else fresh.push(c);
  });
  for (const [key, senses] of seen) if (senses.size > 1) multiple.add(key);
  return {
    fresh,
    bad,
    duplicates,
    multiple: [
      ...new Set(
        fresh
          .filter((x) =>
            multiple.has(
              JSON.stringify([normalize(x.lang), normalize(x.word)]),
            ),
          )
          .map((x) => normalize(x.word)),
      ),
    ],
    missing: fresh.filter((c) => !c.audioRef).length,
  };
}
export function importBatch(db: Library, plan: ReturnType<typeof preflight>) {
  const next = structuredClone(db),
    batch = crypto.randomUUID();
  for (const c of plan.fresh)
    add(next, { ...c, id: crypto.randomUUID(), batch });
  return next;
}
export function undoBatch(db: Library) {
  const batch = db.contents.findLast((c) => c.batch)?.batch;
  if (!batch) return db;
  const ids = new Set(
    db.contents.filter((c) => c.batch === batch).map((c) => c.id),
  );
  const cards = new Set(
    db.cards.filter((c) => ids.has(c.contentId)).map((c) => c.id),
  );
  const events = new Set(
    db.attempts.filter((a) => cards.has(a.cardId)).map((a) => a.eventId),
  );
  return {
    ...db,
    contents: db.contents.filter((c) => !ids.has(c.id)),
    cards: db.cards.filter((c) => !cards.has(c.id)),
    progress: db.progress.filter((p) => !cards.has(p.cardId)),
    attempts: db.attempts.filter((a) => !cards.has(a.cardId)),
    snapshots: db.snapshots.filter((s) => !events.has(s.eventId)),
  };
}
