import fs from "node:fs";
import JSZip from "jszip";
import png from "pngjs";
for (const dir of ["data", "feedback", "uploads/books", "public"])
  fs.mkdirSync(dir, { recursive: true });
function seed(path, data) {
  if (!fs.existsSync(path))
    fs.writeFileSync(
      path,
      typeof data === "string" || Buffer.isBuffer(data)
        ? data
        : JSON.stringify(data, null, 2),
    );
}
fs.copyFileSync(
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  "public/pdf.worker.mjs",
);
for (const name of ["cmaps", "standard_fonts"])
  fs.cpSync("node_modules/pdfjs-dist/" + name, "public/pdf/" + name, {
    recursive: true,
  });
const icon = new png.PNG({ width: 512, height: 512 });
for (let y = 0; y < 512; y++)
  for (let x = 0; x < 512; x++) {
    let d = Math.abs(x - 256);
    icon.data.set(
      d < 164 && d > 9 && y > 184 - d * 0.32 && y < 402 - d * 0.32
        ? [255, 253, 245, 255]
        : [67, 82, 135, 255],
      (y * 512 + x) * 4,
    );
  }
fs.writeFileSync("public/icon.png", png.PNG.sync.write(icon));
seed("feedback/FEEDBACK_QUEUE.md", "# 知屿 · 反馈队列\n");
for (const key of ["feedback", "notes", "vocab"])
  seed("data/" + key + ".json", []);
seed("data/topics.json", [
  {
    id: "autonomous-driving",
    name: "智驾",
    description: "自动驾驶技术、道路安全与风险研究",
    color: "#506699",
  },
  {
    id: "health-insurance",
    name: "健康险",
    description: "健康保障、医疗服务与保险创新",
    color: "#417965",
  },
]);
const title = "Signals of Change";
const chapters = [
  [
    "Reading the Road",
    "读懂道路",
    `At seven in the morning, a delivery van stops beside a school. A small red ball rolls out from behind its wheels. A careful driver slows down before a child appears. The most important object on this road is still invisible.

An autonomous vehicle must make a similar decision. Its sensors can measure the distance to the van with remarkable precision. They cannot see through steel. Engineers call this problem occlusion.

Imagine drawing a map of everything the camera cannot see. As the car moves forward, the shaded region changes shape. A planner can ask how quickly a pedestrian might emerge from that region and whether there is enough room to stop.

The answer depends on the surface of the road. Rain can increase the distance needed to brake. Glare can hide the edge of a puddle. Even a perfect map of the street leaves room for uncertainty.

A cautious vehicle could stop beside every parked van. That would create a different hazard. Drivers behind it might struggle to anticipate its behavior. Good decisions balance the cost of waiting against the consequences of moving too soon.

How should we measure improvement? A million quiet miles on a highway reveal little about a crowded school entrance. We need to know where the vehicle drove and how often it encountered situations that demanded judgment.

One useful test begins with a single recorded encounter. Move the van a little closer to the crossing. Change the speed of the approaching car. Repeat the scene in fading light. Look for the first small change that makes the system hesitate.

The ball is a clue. The skill lies in recognizing what might follow it.`,
  ],
  [
    "The Missing Visit",
    "消失的复诊",
    `A clinic introduced an evening appointment service in June. By December, fewer patients were visiting the emergency department. The director wanted to know whether the new hours had made a difference.

Her first chart showed a promising decline. Her second chart showed that many families had moved away during the summer. Counting visits alone could tell only part of the story.

An analyst began by counting the months that each person had been covered. A family that joined in November contributed two months per member. This gave the team a consistent measure of exposure.

Next she compared patients with similar histories. People who chose evening appointments often worked long shifts. Their earlier records showed missed visits and delayed prescriptions. Access to care depended on the shape of a working day.

The team spoke to a bus driver who had missed three appointments. The last bus from the clinic left before his shift ended. A later appointment helped only after a colleague offered him a ride.

A claim records an encounter that took place. It rarely captures the effort required to get there. The team added a short question about transport to its next survey.

When you read a study, pause at the first encouraging chart. Ask who entered the picture, who left it, and whose experience never became a row in the data.`,
  ],
];
const zip = new JSZip();
zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
zip.file(
  "META-INF/container.xml",
  '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
);
const map = (fn) => chapters.map(fn).join("");
zip.file(
  "book.opf",
  `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:studyhub:signals</dc:identifier><dc:title>${title}</dc:title><dc:creator>Study Hub</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>${map((_, i) => `<item id="c${i}" href="${i}.xhtml" media-type="application/xhtml+xml"/>`)}</manifest><spine>${map((_, i) => `<itemref idref="c${i}"/>`)}</spine></package>`,
);
const page = (body) =>
  `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en"><head><title>${title}</title></head><body>${body}</body></html>`;
zip.file(
  "nav.xhtml",
  page(
    '<nav epub:type="toc"><ol>' +
      map(([name], i) => `<li><a href="${i}.xhtml">${name}</a></li>`) +
      "</ol></nav>",
  ),
);
chapters.forEach(([name, cn, body], i) =>
  zip.file(
    i + ".xhtml",
    page(
      "<h1>" +
        name +
        "</h1><p>" +
        cn +
        "</p><p>" +
        body.replaceAll("\n\n", "</p><p>") +
        "</p>",
    ),
  ),
);
seed(
  "uploads/books/signals.epub",
  await zip.generateAsync({ type: "nodebuffer" }),
);
seed("data/books.json", [
  {
    id: "signals",
    title,
    author: "Study Hub",
    format: "epub",
    topic: "autonomous-driving",
    status: "在读",
    chapter: 0,
    ratio: 0,
    progress: 0,
  },
]);
