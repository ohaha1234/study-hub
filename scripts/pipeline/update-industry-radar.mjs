import { run, read, save, hash, log } from "./common.mjs";
import { scan, strings, extract } from "./feeds.mjs";
const sources = {
  CMS: "https://www.cms.gov/newsroom/rss-feeds",
  "Health Affairs":
    "https://www.healthaffairs.org/action/showFeed?type=etoc&feed=rss&jc=hlthaff",
  IIHS: "https://www.iihs.org/rss/news",
  arXiv: "https://rss.arxiv.org/rss/cs.RO",
  "Federal Register":
    "https://www.federalregister.gov/api/v1/documents.rss?conditions%5Bagencies%5D%5B%5D=national-highway-traffic-safety-administration",
};
export function recent(rows, known, now = Date.now()) {
  return rows.filter((x) => {
    if (x.date > now || !(now - x.date <= 7 * 86400000) || known.has(x.url))
      return false;
    known.add(x.url);
    return true;
  });
}
const spec =
  "仅保留涉及健康险支付与定价、自动驾驶安全与车险责任的原始研究、监管或数据披露。返回 {density:整数0到10,evidence:一段可在原文精确找到的关键事实英文原句,coreFact:具体新事实,mechanism:因果机制,implication:险企启示,tags:字符串数组,category:分类}。车险分类限技术路线、责任与 UBI 定价、政策进展。信息不足返回 null。";
await run(import.meta, "radar", async (state) => {
  const path = "data/industry-radar.json",
    data = read(path),
    feeds = await scan(sources);
  const seen = new Set(state.seen),
    known = new Set(data.items.map((i) => i.url)),
    pool = [];
  for (const [source, rows] of Object.entries(feeds)) {
    const tab = ["CMS", "Health Affairs"].includes(source) ? "kyh" : "auto";
    const relevant =
      tab === "kyh"
        ? /medicaid|medicare|health insurance|premium|risk adjustment|coverage|reimbursement|payment/i
        : /automated driving|autonomous (vehicle|driving)|driver assistance|ADAS|self.driving|crash avoidance|collision avoidance|automated vehicle/i;
    for (const x of recent(rows, known)) {
      const input = x.title + " " + x.description;
      if (seen.has(hash(x.url)) || !relevant.test(input) || input.length < 110)
        continue;
      pool.push({
        ...x,
        input,
        tab,
        source,
        rank: (input.match(/\d+(?:\.\d+)?%?/g) || []).length,
      });
    }
  }
  const accepted = [];
  for (const x of pool.sort((a, b) => b.rank - a.rank).slice(0, 8)) {
    const d = extract(spec + " 当前领域 " + x.tab, x.input.slice(0, 8000));
    const id = hash(x.url);
    seen.add(id);
    if (
      !d ||
      !Number.isInteger(d.density) ||
      d.density < 7 ||
      d.density > 10 ||
      !strings([
        d.coreFact,
        d.mechanism,
        d.implication,
        d.category,
        d.evidence,
      ]) ||
      !strings(d.tags) ||
      d.evidence.length < 20 ||
      !x.input.includes(d.evidence)
    )
      continue;
    if (
      x.tab === "auto" &&
      !["技术路线", "责任与 UBI 定价", "政策进展"].includes(d.category)
    )
      continue;
    const { coreFact, mechanism, implication, tags, category } = d;
    accepted.push({
      density: d.density,
      item: {
        id: id.slice(0, 24),
        title: x.title,
        date: new Date(x.date).toISOString().slice(0, 10),
        url: x.url,
        source: x.source,
        tab: x.tab,
        urlVerified: true,
        coreFact,
        mechanism,
        implication,
        tags,
        category,
      },
    });
  }
  const items = accepted
    .sort((a, b) => b.density - a.density)
    .slice(0, 5)
    .map((a) => a.item);
  log(
    "radar sources " +
      Object.keys(feeds).length +
      " candidates " +
      pool.length +
      " accepted " +
      items.length,
  );
  if (items.length) {
    // Keep the original eight entries for both tabs and all three auto categories.
    data.items = [...items, ...data.items];
    if (data.items.length > 108)
      data.items = [...data.items.slice(0, 100), ...data.items.slice(-8)];
    save(path, data);
  }
  state.seen = [...seen].slice(-3000);
});
