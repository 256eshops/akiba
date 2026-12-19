// Regenerate the checked-in web icons and WhatsApp artwork with node scripts/brand.mjs.
import { readFile, writeFile } from "node:fs/promises";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import sharp from "sharp";

const source = await readFile("public/favicon.svg");
const icon = (size) => sharp(source, { density: 720 }).resize(size, size);
const cream = "#fff8e9";
for (const size of [180, 192, 512]) {
  const path = size === 180 ? "apple-touch-icon" : "images/akiba-" + size;
  await icon(size)
    .flatten({ background: cream })
    .png()
    .toFile("public/" + path + ".png");
}

// Package three PNG resolutions in one ICO directory for legacy clients.
const sizes = [16, 32, 48];
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
const icons = [header];
for (const [i, size] of sizes.entries()) {
  const png = await icon(size).png().toBuffer();
  const entry = 6 + 16 * i;
  header[entry] = header[entry + 1] = size;
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(png.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  icons.push(png);
  offset += png.length;
  if (size === 32) await writeFile("public/favicon-32x32.png", png);
}
await writeFile("public/favicon.ico", Buffer.concat(icons));

const canvas = createCanvas(1200, 630);
const ctx = canvas.getContext("2d");
ctx.fillStyle = "#0b382b";
ctx.fillRect(0, 0, 1200, 630);
// Keep the identity inside WhatsApp's square thumbnail crop.
for (const right of [false, true]) {
  ctx.save();
  if (right) {
    ctx.translate(1200, 630);
    ctx.rotate(Math.PI);
  }
  for (let i = -2; i < 4; i++) {
    ctx.save();
    ctx.translate(0, 315 + i * 256);
    for (const [x, color] of [
      [312, "#134333"],
      [280, "#0b382b"],
      [256, "#1a513c"],
      [224, "#0b382b"],
      [200, "#f48323"],
      [168, "#0b382b"],
      [144, "#ffbe5c"],
      [132, "#0b382b"],
      [108, "#27815b"],
      [55, "#0b382b"],
      [32, cream],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 128, -128);
      ctx.lineTo(x - 256, 0);
      ctx.lineTo(x - 128, 128);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}
ctx.drawImage(
  await loadImage(await icon(560).png().toBuffer()),
  460,
  100,
  280,
  280,
);
if (
  !GlobalFonts.registerFromPath(
    "node_modules/@fontsource/inter/files/inter-latin-800-normal.woff",
    "Akiba",
  )
)
  throw Error("Missing brand font");
ctx.font = "144px Akiba";
ctx.textAlign = "center";
ctx.fillStyle = cream;
ctx.fillText("AKIBA", 600, 535);
await writeFile(
  "public/images/akiba-share.jpg",
  canvas.toBuffer("image/jpeg", 92),
);

// A small, baseline JPEG for messaging clients. Keep the wide card for Twitter.
const square = createCanvas(640, 640);
const thumbnail = square.getContext("2d");
thumbnail.fillStyle = "#0b382b";
thumbnail.fillRect(0, 0, 640, 640);
thumbnail.drawImage(
  await loadImage(await icon(640).png().toBuffer()),
  150,
  68,
  340,
  340,
);
thumbnail.font = "146px Akiba";
thumbnail.textAlign = "center";
thumbnail.fillStyle = cream;
thumbnail.fillText("AKIBA", 320, 554);
await sharp(square.toBuffer("image/png"))
  .jpeg({ quality: 88, progressive: false })
  .toFile("public/akiba-v2.jpg");
