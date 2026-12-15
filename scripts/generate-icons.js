import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function createCRC32Table() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }
  return table;
}

const crcTable = createCRC32Table();
function crc32(buf) {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'binary');
  const crcBuf = Buffer.alloc(4);
  const toCrc = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(toCrc), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makePng(width, height, getPixel) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8 bit
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflated
  ihdr[11] = 0; // adaptive filter
  ihdr[12] = 0; // non-interlaced

  const scanlineLen = 1 + width * 4;
  const rawData = Buffer.alloc(scanlineLen * height);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * scanlineLen;
    rawData[rowOffset] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = getPixel(x, y, width, height);
      const pxOffset = rowOffset + 1 + x * 4;
      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = a;
    }
  }

  const idatData = zlib.deflateSync(rawData, { level: 9 });
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', idatData);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// Distance to rounded rectangle
function distRoundRect(px, py, rx, ry, rw, rh, rad) {
  const cx = Math.max(rx + rad, Math.min(px, rx + rw - rad));
  const cy = Math.max(ry + rad, Math.min(py, ry + rh - rad));
  return Math.hypot(px - cx, py - cy) - rad;
}

// Render tooth/smile brand icon
function renderBrandIcon(size, isMaskable = false) {
  return makePng(size, size, (x, y, w, h) => {
    const nx = x / w;
    const ny = y / h;

    // Background gradient: wine shades
    // If maskable, fill whole area with full bleed background
    // If not maskable, give nice rounded corners
    let bgAlpha = 255;
    if (!isMaskable) {
      const pad = size * 0.04;
      const rad = size * 0.22;
      const d = distRoundRect(x, y, pad, pad, size - pad * 2, size - pad * 2, rad);
      if (d > 0.5) bgAlpha = 0;
      else if (d > -0.5) bgAlpha = Math.round((0.5 - d) * 255);
    }

    if (bgAlpha === 0) return [0, 0, 0, 0];

    // Wine gradient calculation
    const gradT = (nx + ny) / 2;
    // #8a3043 (138, 48, 67) to #4d1622 (77, 22, 34)
    const bgR = Math.round(138 + (77 - 138) * gradT);
    const bgG = Math.round(48 + (22 - 48) * gradT);
    const bgB = Math.round(67 + (34 - 67) * gradT);

    // Inner icon area (scaled down if maskable for 15% safe-zone margin)
    const scale = isMaskable ? 0.7 : 0.85;
    const ox = (nx - 0.5) / scale + 0.5;
    const oy = (ny - 0.5) / scale + 0.5;

    // Check if inside tooth silhouette
    // Tooth centered around ox: 0.5, oy: 0.55
    const dx = Math.abs(ox - 0.5);
    const dy = oy - 0.52;

    // Tooth crown and roots mathematical approximation
    let inTooth = false;
    if (oy >= 0.22 && oy <= 0.82 && dx <= 0.24) {
      // Top crown dome
      if (oy < 0.45) {
        const dome = Math.hypot(dx - 0.1, oy - 0.35);
        if (dome <= 0.14 || (dx <= 0.22 && oy >= 0.32)) {
          inTooth = true;
        }
      } else if (oy >= 0.45 && oy <= 0.62) {
        // Body
        if (dx <= 0.22 - (oy - 0.45) * 0.3) {
          inTooth = true;
        }
      } else if (oy > 0.62 && oy <= 0.82) {
        // Two roots: left and right
        const rootDx = Math.abs(dx - 0.1);
        if (rootDx <= 0.06 - (oy - 0.62) * 0.15 && dx >= 0.02) {
          inTooth = true;
        }
      }
    }

    // Smile arc check
    // Arc from ox: 0.35 to 0.65, around oy: 0.50
    let inSmile = false;
    if (ox >= 0.36 && ox <= 0.64 && oy >= 0.47 && oy <= 0.56) {
      const arcY = 0.48 + 0.22 * Math.pow((ox - 0.5) / 0.15, 2);
      if (Math.abs(oy - arcY) < 0.022) {
        inSmile = true;
      }
    }

    // Sparkle star top-right
    let inSparkle = false;
    const spX = ox - 0.72;
    const spY = oy - 0.28;
    const spDist = Math.hypot(spX, spY);
    if (spDist < 0.08) {
      const astDist = Math.abs(spX) * Math.abs(spY);
      if (astDist < 0.0012 && (Math.abs(spX) < 0.07 || Math.abs(spY) < 0.07)) {
        inSparkle = true;
      }
    }

    if (inSparkle) {
      return [230, 205, 208, bgAlpha]; // rosé accent #e6cdd0
    }

    if (inSmile && inTooth) {
      return [114, 38, 55, bgAlpha]; // signature wine #722637
    }

    if (inTooth) {
      // Pure white/cream tooth with soft shading
      const toothShade = Math.round(255 - dy * 35);
      return [toothShade, Math.min(255, toothShade + 2), toothShade, bgAlpha];
    }

    // Subtle hairline circular border
    const borderDist = Math.hypot(ox - 0.5, oy - 0.5);
    if (Math.abs(borderDist - 0.46) < 0.006) {
      return [230, 205, 208, Math.round(bgAlpha * 0.35)];
    }

    return [bgR, bgG, bgB, bgAlpha];
  });
}

const outDir = path.resolve('public');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

console.log('Generating PWA icons...');
const icon192 = renderBrandIcon(192, false);
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), icon192);

const icon512 = renderBrandIcon(512, false);
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), icon512);

const maskable512 = renderBrandIcon(512, true);
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), maskable512);

const appleIcon = renderBrandIcon(180, false);
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), appleIcon);

// Simple favicon.ico (can be a 48x48 PNG inside ICO wrapper or 32x32)
const fav32 = renderBrandIcon(32, false);
// Write ICO format with 1 image
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0); // reserved
icoHeader.writeUInt16LE(1, 2); // type 1 = ICO
icoHeader.writeUInt16LE(1, 4); // 1 image

const icoEntry = Buffer.alloc(16);
icoEntry.writeUInt8(32, 0); // width
icoEntry.writeUInt8(32, 1); // height
icoEntry.writeUInt8(0, 2); // color count
icoEntry.writeUInt8(0, 3); // reserved
icoEntry.writeUInt16LE(1, 4); // color planes
icoEntry.writeUInt16LE(32, 6); // bits per pixel
icoEntry.writeUInt32LE(fav32.length, 8); // image size
icoEntry.writeUInt32LE(22, 12); // offset

fs.writeFileSync(path.join(outDir, 'favicon.ico'), Buffer.concat([icoHeader, icoEntry, fav32]));
console.log('Icons generated successfully!');
