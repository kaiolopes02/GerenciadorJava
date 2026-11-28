// Gera os PNGs do PWA a partir dos SVGs em public/icons.
// Uso: npm run icons
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
const rounded = await readFile(join(dir, "favicon.svg"));
const square = await readFile(join(dir, "favicon-square.svg"));

const targets = [
  { svg: square, file: "icon-192.png", size: 192 },
  { svg: square, file: "icon-512.png", size: 512 },
  { svg: square, file: "maskable-512.png", size: 512 },
  { svg: square, file: "apple-touch-icon.png", size: 180 },
  // Versão arredondada para navegadores que pedem PNG pequeno.
  { svg: rounded, file: "icon-32.png", size: 32 }
];

for (const { svg, file, size } of targets) {
  await sharp(svg, { density: 384 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(join(dir, file));
  console.log(`${file} ${size}x${size}`);
}
