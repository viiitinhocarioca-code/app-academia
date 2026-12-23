import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const [, , inputPath, slug, batchFolder = "lote-01"] = process.argv;

if (!inputPath || !slug) {
  console.error(
    "Usage: node scripts/export-mascot-cover.mjs <inputImagePath> <slug> [batchFolder]",
  );
  process.exit(1);
}

const projectRoot = process.cwd();
const webpDir = path.join(
  projectRoot,
  "public",
  "detalhes-treino-assets",
  "capas",
);
const keyframeDir = path.join(
  projectRoot,
  "docs",
  "video-keyframes",
  batchFolder,
);

fs.mkdirSync(webpDir, { recursive: true });
fs.mkdirSync(keyframeDir, { recursive: true });

for (const [w, h] of [
  [640, 320],
  [960, 480],
  [1440, 720],
]) {
  const outWebp = path.join(webpDir, `${slug}-${w}.webp`);
  const info = await sharp(inputPath)
    .resize(w, h, { fit: "cover", position: "center" })
    .webp({ quality: 86, effort: 5 })
    .toFile(outWebp);
  console.log(`WEBP ${outWebp} (${info.width}x${info.height}, ${info.size} bytes)`);
}

const outJpg = path.join(keyframeDir, `${slug}.jpg`);
const jpgInfo = await sharp(inputPath)
  .resize(1440, 720, { fit: "cover", position: "center" })
  .jpeg({ quality: 92, mozjpeg: true })
  .toFile(outJpg);
console.log(`KEYFRAME ${outJpg} (${jpgInfo.width}x${jpgInfo.height}, ${jpgInfo.size} bytes)`);
