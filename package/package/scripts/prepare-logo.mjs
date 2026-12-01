import fs from "fs/promises";
import path from "path";
import sharp from "sharp";

const imagesDir = path.resolve("src/assets/images");
const lottieDir = path.resolve("src/assets/lottie/images");
const source = path.join(imagesDir, "logo-source.png");

/**
 * Match the navbar: cream writing, gold accent. The old navy reads as blue
 * on the dark bar and is the only blue on the site, so it becomes cream.
 */
function recolor(data) {
  const gold = [197, 160, 89];
  const cream = [245, 237, 224];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    if (max < 8) continue;
    const isBlue = b > r + 12 && b >= g;
    const target = isBlue ? cream : gold;
    const peak = isBlue ? b : max;
    const srcPeak = isBlue ? 89 : 148;
    const scale = Math.min(1.15, peak / srcPeak);
    data[i] = Math.min(255, Math.round(target[0] * scale));
    data[i + 1] = Math.min(255, Math.round(target[1] * scale));
    data[i + 2] = Math.min(255, Math.round(target[2] * scale));
  }
}

/** Drop the black field, including holes inside letters. Navy stays. */
function knockoutBlack(data) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const blue = b > r + 15 && b >= g;
    if (blue) continue;
    if (max < 28 && max - min < 18) {
      data[i + 3] = 0;
      continue;
    }
    if (max < 42 && max - min < 16) {
      data[i + 3] = Math.round(255 * ((max - 22) / 24));
    }
  }
}

function trimAlpha(data, width, height, pad = 12) {
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const src = ((y + minY) * width + minX) * 4;
    data.copy(out, y * w * 4, src, src + w * 4);
  }
  return { data: out, width: w, height: h };
}

/** Top mark only: globe, monogram, and plane. Stops at the gap above the wordmark. */
function cropSymbol(data, width, height) {
  const rowCount = new Array(height).fill(0);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 20) rowCount[y]++;
    }
  }
  let gapStart = -1;
  let gapEnd = -1;
  let run = -1;
  for (let y = Math.round(height * 0.25); y < height; y++) {
    if (rowCount[y] < 8) {
      if (run < 0) run = y;
    } else if (run >= 0) {
      const len = y - run;
      if (len > 12) {
        gapStart = run;
        gapEnd = y - 1;
        break;
      }
      run = -1;
    }
  }
  const cut = gapStart > 0 ? gapStart : Math.round(height * 0.62);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < cut; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const pad = 22;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(cut - 1, maxY + pad);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const src = ((y + minY) * width + minX) * 4;
    data.copy(out, y * w * 4, src, src + w * 4);
  }
  return { data: out, width: w, height: h, gap: [gapStart, gapEnd] };
}

async function writeRaster(filePath, raw, width, height, kind) {
  let pipeline = sharp(raw, { raw: { width, height, channels: 4 } });
  if (kind === "webp") pipeline = pipeline.webp({ quality: 98, effort: 6, alphaQuality: 100 });
  else pipeline = pipeline.png({ compressionLevel: 9, effort: 10 });
  const buf = await pipeline.toBuffer();
  let lastError;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      await fs.writeFile(filePath, buf);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  if (lastError) throw lastError;
  console.log(`${path.basename(filePath)}: ${width}x${height}, ${(buf.length / 1024).toFixed(1)}KB`);
}

async function writeLogoSet(baseName, raw, width, height, targetWidth) {
  const targetHeight = Math.max(1, Math.round((targetWidth * height) / width));
  const resized = await sharp(raw, { raw: { width, height, channels: 4 } })
    .resize(targetWidth, targetHeight, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .raw()
    .toBuffer();
  await writeRaster(path.join(imagesDir, `${baseName}.png`), resized, targetWidth, targetHeight, "png");
  await writeRaster(path.join(imagesDir, `${baseName}.webp`), resized, targetWidth, targetHeight, "webp");
  return { width: targetWidth, height: targetHeight };
}

async function writeLottie(raw, width, height) {
  const png = await sharp(raw, { raw: { width, height, channels: 4 } })
    .resize(300, 323, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
  const targets = [
    path.join(lottieDir, "img_0.png"),
    path.join(lottieDir, "desktop", "img_0.png"),
    path.join(lottieDir, "mobile", "img_0.png"),
  ];
  for (const file of targets) await fs.writeFile(file, png);
  console.log("lottie img_0.png: contained in 300x323");
}

async function writeFavicon(raw, width, height) {
  const symbol = cropSymbol(raw, width, height);
  console.log(`favicon crop ${symbol.width}x${symbol.height} gap=${symbol.gap.join("-")}`);
  const side = Math.max(symbol.width, symbol.height);
  const square = await sharp(symbol.data, {
    raw: { width: symbol.width, height: symbol.height, channels: 4 },
  })
    .resize(side, side, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .resize(32, 32)
    .png()
    .toBuffer();
  const png = square;
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header[6] = 32;
  header[7] = 32;
  header[8] = 0;
  header[9] = 0;
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(22, 18);
  await fs.writeFile(path.join(imagesDir, "favicon.ico"), Buffer.concat([header, png]));
  console.log("favicon.ico updated");
}

async function main() {
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(`Source: ${info.width}x${info.height}`);
  knockoutBlack(data);
  recolor(data);
  const trimmed = trimAlpha(data, info.width, info.height);
  console.log(`Trimmed: ${trimmed.width}x${trimmed.height}`);

  const w1 = Math.max(1, Math.round(trimmed.width / 3));
  const w2 = Math.max(1, Math.round((trimmed.width * 2) / 3));
  const one = await writeLogoSet("logo-dark", trimmed.data, trimmed.width, trimmed.height, w1);
  const two = await writeLogoSet("logo-dark@2x", trimmed.data, trimmed.width, trimmed.height, w2);
  const three = await writeLogoSet("logo-dark@3x", trimmed.data, trimmed.width, trimmed.height, trimmed.width);

  const symbol = cropSymbol(trimmed.data, trimmed.width, trimmed.height);
  const sw1 = Math.max(1, Math.round(symbol.width / 3));
  const sw2 = Math.max(1, Math.round((symbol.width * 2) / 3));
  const mark = await writeLogoSet("logo-mark", symbol.data, symbol.width, symbol.height, sw1);
  await writeLogoSet("logo-mark@2x", symbol.data, symbol.width, symbol.height, sw2);
  await writeLogoSet("logo-mark@3x", symbol.data, symbol.width, symbol.height, symbol.width);
  console.log(`Navbar mark 1x=${mark.width}x${mark.height}`);

  await writeLottie(trimmed.data, trimmed.width, trimmed.height);
  try {
    await writeFavicon(trimmed.data, trimmed.width, trimmed.height);
  } catch (err) {
    console.warn("favicon.ico skipped:", err.message);
  }

  console.log(`Done. 1x=${one.width}x${one.height}, 2x=${two.width}x${two.height}, 3x=${three.width}x${three.height}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
