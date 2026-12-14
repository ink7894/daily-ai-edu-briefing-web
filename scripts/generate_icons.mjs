import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, "..", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

// Minimal pure-Node PNG encoder for crisp iOS PWA icons
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function createIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      // Smooth diagonal indigo gradient background
      const t = (x + y) / (2 * size);
      let r = Math.round(30 + t * 24);
      let g = Math.round(72 + t * 38);
      let b = Math.round(176 + t * 44);
      let a = 255;

      // Subtle inner warm card representing a daily paper briefing
      const pad = size * 0.2;
      const inCard = x >= pad && x <= size - pad && y >= pad && y <= size - pad;
      const cornerR = size * 0.08;
      let cardMask = inCard;
      if (inCard) {
        const dx = Math.max(pad + cornerR - x, 0, x - (size - pad - cornerR));
        const dy = Math.max(pad + cornerR - y, 0, y - (size - pad - cornerR));
        if (dx * dx + dy * dy > cornerR * cornerR) cardMask = false;
      }

      if (cardMask) {
        r = 250; g = 249; b = 246;
        // Accent header bar + text lines inside the paper icon
        const relX = (x - pad) / (size - 2 * pad);
        const relY = (y - pad) / (size - 2 * pad);

        const isTopAccent = relX >= 0.14 && relX <= 0.48 && relY >= 0.18 && relY <= 0.27;
        const isLine1 = relX >= 0.14 && relX <= 0.86 && relY >= 0.39 && relY <= 0.47;
        const isLine2 = relX >= 0.14 && relX <= 0.86 && relY >= 0.56 && relY <= 0.64;
        const isLine3 = relX >= 0.14 && relX <= 0.66 && relY >= 0.73 && relY <= 0.81;

        if (isTopAccent) {
          r = 36; g = 82; b = 184;
        } else if (isLine1 || isLine2 || isLine3) {
          r = 44; g = 56; b = 74;
        }
      }

      // Soft sparkle dot in top-right of card
      const sx = size * 0.69;
      const sy = size * 0.335;
      const dist = Math.hypot(x - sx, y - sy);
      if (dist <= size * 0.055) {
        r = 245; g = 158; b = 11;
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

for (const size of [180, 192, 512]) {
  fs.writeFileSync(path.join(iconsDir, `icon-${size}.png`), createIconPng(size));
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E48B0"/>
      <stop offset="100%" stop-color="#366EDC"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#g)"/>
  <rect x="25" y="25" width="78" height="78" rx="12" fill="#FAF9F6"/>
  <rect x="36" y="39" width="28" height="8" rx="4" fill="#2452B8"/>
  <circle cx="88" cy="43" r="6" fill="#F59E0B"/>
  <rect x="36" y="56" width="56" height="7" rx="3.5" fill="#2C384A"/>
  <rect x="36" y="70" width="56" height="7" rx="3.5" fill="#2C384A"/>
  <rect x="36" y="84" width="38" height="7" rx="3.5" fill="#2C384A"/>
</svg>
`;
fs.writeFileSync(path.join(iconsDir, "icon.svg"), svg, "utf8");
console.log("Generated PNG and SVG PWA icons.");
