// Gera os PNGs do PWA a partir dos SVGs em public/icons.
// Uso: npm run icons
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
const read = (name) => readFile(join(dir, name));

const [square, maskable, small] = await Promise.all([
  read("favicon-square.svg"),
  read("favicon-maskable.svg"),
  read("favicon-small.svg")
]);

const targets = [
  { svg: small, file: "icon-16.png", size: 16 },
  { svg: small, file: "icon-32.png", size: 32 },
  { svg: square, file: "icon-192.png", size: 192 },
  { svg: square, file: "icon-512.png", size: 512 },
  { svg: maskable, file: "maskable-512.png", size: 512 },
  { svg: square, file: "apple-touch-icon.png", size: 180 }
];

for (const { svg, file, size } of targets) {
  await sharp(svg, { density: 384 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(join(dir, file));
  console.log(`${file} ${size}x${size}`);
}
