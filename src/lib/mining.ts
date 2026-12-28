import { add, type Library } from "./learning/model";
import type { Phrase } from "./hub-models";
const normalize = (s: string) =>
  s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
export function mine(
  db: Library,
  p: Phrase,
  source: { id: string; title: string },
) {
  const key = normalize(p.word);
  if (
    !key ||
    db.contents.some(
      (c) =>
        c.lang.startsWith("en") &&
        normalize(c.word) === key &&
        normalize(c.meaning) === normalize(p.meaning),
    )
  )
    return false;
  const id = "hub-" + encodeURIComponent(key + "|" + normalize(p.meaning));
  if (db.contents.some((c) => c.id === id)) return false;
  add(
    db,
    {
      id,
      word: p.word,
      meaning: p.meaning,
      sense: p.meaning,
      lang: "en",
      phonetic: "",
      example: p.example,
      source,
      version: 1,
      mined: true,
    },
    "recognition",
  );
  return true;
}
