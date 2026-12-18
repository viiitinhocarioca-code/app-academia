import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

async function main() {
  const iconsDir = path.join(process.cwd(), "public", "icons");
  const svgPath = path.join(iconsDir, "icon-192.svg");
  if (!fs.existsSync(svgPath)) {
    throw new Error(`SVG base ausente: ${svgPath}`);
  }

  const targets = [
    { file: "icon-192.png", size: 192, flatten: false },
    { file: "icon-512.png", size: 512, flatten: false },
    { file: "apple-touch-icon.png", size: 180, flatten: true },
  ];

  const results = [];
  for (const target of targets) {
    const outPath = path.join(iconsDir, target.file);
    let pipeline = sharp(svgPath, { density: 300 }).resize(
      target.size,
      target.size,
    );
    if (target.flatten) {
      pipeline = pipeline.flatten({ background: "#090909" });
    }
    await pipeline.png({ compressionLevel: 9 }).toFile(outPath);
    results.push({
      file: target.file,
      size: target.size,
      bytes: fs.statSync(outPath).size,
    });
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
