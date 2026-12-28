import fs from "node:fs";
import png from "pngjs";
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
        ? [255, 255, 255, 255]
        : [184, 92, 56, 255],
      (y * 512 + x) * 4,
    );
  }
fs.writeFileSync("public/icon.png", png.PNG.sync.write(icon));
