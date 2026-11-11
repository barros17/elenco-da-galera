/**
 * Gera public/icon-512-maskable.png a partir de public/icon-512.png
 * com 10% de padding (safe zone) para o formato maskable PWA.
 *
 * Requer: npm install -g @squoosh/cli  ou  npx @squoosh/cli
 * Alternativa simples com sharp:
 *   npm install sharp
 *   node scripts/gen-maskable-icon.mjs
 */

import sharp from "sharp";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "public", "icon-512.png");
const DEST = join(root, "public", "icon-512-maskable.png");
const SIZE = 512;
const PAD = Math.round(SIZE * 0.1); // 10 % de padding = área segura
const INNER = SIZE - PAD * 2; // 410 px

const src = sharp(SRC).resize(INNER, INNER, {
  fit: "contain",
  background: { r: 0, g: 0, b: 0, alpha: 0 },
});

await sharp({
  create: {
    width: SIZE,
    height: SIZE,
    channels: 4,
    background: { r: 20, g: 20, b: 20, alpha: 255 },
  },
})
  .composite([{ input: await src.toBuffer(), top: PAD, left: PAD }])
  .png()
  .toFile(DEST);

console.log(`✓ ${DEST} gerado com ${PAD}px de safe zone em cada lado.`);
