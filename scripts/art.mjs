import fs from "node:fs";
let seed = 17;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const svg = (name, w, h, content) =>
  fs.writeFileSync(
    "public/" + name + ".svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><filter id="grain"><feTurbulence baseFrequency=".64" numOctaves="3" stitchTiles="stitch"/></filter><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ccdaeb"/><stop offset=".62" stop-color="#fff0d9"/><stop offset="1" stop-color="#9eb4ce"/></linearGradient></defs>${content}<rect width="100%" height="100%" opacity=".14" filter="url(#grain)"/></svg>`,
  );
const path = (d, c) => `<path d="${d}" fill="${c}"/>`;
const ridge = (heights, color, rough = 2) =>
  path(
    "M0 300 " +
      repeat(301, (i) => {
        const x = (i * (heights.length - 1)) / 301,
          j = Math.floor(x);
        return (
          "L" +
          i * 2 +
          " " +
          (
            heights[j] +
            (heights[j + 1] - heights[j]) * (x - j) +
            rough * (rand() + Math.sin(i / 4) + 0.4 * Math.cos(i))
          ).toFixed(1)
        );
      }) +
      "V300Z",
    color,
  );
const trees = (x, y, height, color) =>
  `<g transform="translate(${x} ${y}) scale(${height / 100})" fill="${color}"><path d="M-1 0V-96H1V0"/>${repeat(12, (i) => `<path d="M0 ${-100 + i * 6}l${-4 - i} ${14 + i * 0.5}l${4 + i} -3l${4 + i} 3Z"/>`)}</g>`;
svg(
  "lake",
  600,
  240,
  `<rect width="600" height="240" fill="url(#sky)"/><circle cx="375" cy="79" r="32" fill="#fff9e6"/>
${ridge([120, 80, 106, 65, 96, 74, 107, 92, 107, 78, 49, 72, 30], "#b7c5d6")}
${ridge([80, 108, 123, 99, 111, 128, 110, 125, 107, 93, 92, 67, 48], "#91a9c3")}
${ridge([97, 80, 79, 120, 126, 141, 144, 160, 170, 130, 98, 115, 77], "#6786a8")}
<path fill="#c1d3df" d="M0 147H600V240H0Z"/>
${repeat(220, () => `<rect x="${rand() * 600}" y="${148 + rand() * 92}" width="${3 + rand() * 46}" height=".9" fill="${rand() > 0.5 ? "#e6edf1" : "#9bb4ca"}"/>`)}
${repeat(45, () => `<rect x="${340 + rand() * 43}" y="${148 + rand() * 55}" width="${rand() * 38}" height="1.5" fill="#fff0d7"/>`)}
<path fill="#4b698d" d="M600 91Q533 111 476 142L396 153H600Z"/>
${repeat(90, (i) => trees(450 + i * 1.8, 151 - i * 0.46, rand() * (10 + i * 0.42), "#4b698d"))}
<path fill="#304e72" d="M600 135L510 180L441 203L375 212L262 240H600Z"/>
${repeat(94, (i) => trees(407 + i * 2.2, 211 - i * 0.54, rand() * (15 + i * 1.38), "#304e72"))}
<path d="M311 181h35l-6 5h-24Z" fill="#263d5b"/><path d="M329 179v-43l-16 43ZM332 179v-36l11 36Z" fill="#fffdf2"/>
<path stroke="#495f79" fill="none" stroke-width="1.6" d="M263 47q7 0 10 5q2-6 10-7M292 37q4 0 7 3q2-4 7-5M300 60q4-1 7 3q3-4 7-4"/>`,
);
svg(
  "cover",
  150,
  214,
  `<rect width="150" height="214" fill="#1e3552"/>${repeat(90, () => `<circle cx="${rand() * 150}" cy="${rand() * 140}" r="${rand() * 0.8}" fill="white"/>`)}
<circle cx="101" cy="132" r="26" fill="#efbe86"/>${ridge([134, 116, 151, 126, 100, 105, 134, 143, 120, 109, 111, 90, 78], "#778eaa")}${ridge([125, 150, 145, 161, 130, 120, 134, 143, 120, 109, 111, 90, 78], "#445e81")}${ridge([164, 159, 182, 153, 100, 105, 134, 143, 120, 109, 111, 90, 78], "#162b48")}
<path fill="#ecdbc3" d="M80 157Q29 163 79 171T52 214H20Q140 180 73 174T80 157"/>`,
);
svg(
  "road",
  260,
  150,
  `<circle cx="158" cy="74" r="68" fill="#eaf1fb"/><circle cx="184" cy="46" r="21" fill="#ffdeb2"/>
${ridge([113, 95, 77, 48, 68, 35, 71, 55, 39, 80, 45, 60, 30], "#c6d8ee")}
${ridge([110, 85, 96, 74, 83, 66, 74, 62, 39, 80, 45, 60, 30], "#93b1d4")}
<path fill="#dce6f6" d="M0 108L260 76V150H0Z"/><path fill="#748eb3" d="M144 84Q219 89 151 100T38 150H228Q84 122 173 102T144 84"/>
<path fill="none" stroke="white" stroke-width="2" stroke-dasharray="9 6" d="M120 150Q77 121 158 102T144 84"/>
${repeat(18, (i) => trees(198 + i * 4, 105 + rand() * 10, 20 + rand() * 53, "#54739b"))}
<g transform="translate(132 105)"><rect x="0" y="12" width="40" height="13" rx="4" fill="#273f61"/><path d="M0 20V10L7 1Q20 -2 33 1L40 10V20Z" fill="white"/><path fill="#385279" d="M5 9L9 2H31L35 9Z"/><path stroke="#c87762" stroke-width="3" d="M1 14H10M30 14H39"/></g>`,
);
const leaf = (x, y, angle, size, c) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})"><path d="M0 0Q-40 -34 0 -80Q35 -39 0 0" fill="${c}"/><path d="M0 0V-65" stroke="white" opacity=".7"/></g>`;
svg(
  "health",
  260,
  150,
  `<circle cx="155" cy="81" r="69" fill="#e3f1e9"/><path d="M0 150Q65 64 164 98T260 72V150Z" fill="#c0dbcf"/>
${repeat(13, (i) => leaf(165 + rand() * 45, 149, i * 12 - 75, rand() + 0.6, ["#8bb6ac", "#63968d", "#aacbb7"][i % 3]))}
<path d="M147 37Q170 52 191 53Q195 110 147 128Q100 110 103 53Q127 50 147 37" fill="#f7fcf9" stroke="#78a89d" stroke-width="4"/>
<path d="M147 62V101M128 81H166" stroke="#579287" stroke-width="13"/>
${leaf(104, 150, -50, 1.1, "#78aa96")}${leaf(202, 156, 56, 0.94, "#4b8279")}${leaf(115, 154, -18, 0.68, "#a5c9aa")}`,
);
