// Makes every icon PNG from the two SVG sources in store/shared/icons/ (docs/design.md
// §9): the extension's own icons in public/icons/ and the store logos in store/edge/ and
// store/chrome/.
// Run it with `npm run icons` after changing an SVG, then commit the SVG and the PNGs.
// `npm run icons -- --check` (run by CI) changes nothing: it fails if a PNG doesn't
// match its SVG, for example when an SVG was edited and the PNGs weren't remade.
//
// Each icon is drawn large and averaged down (a box filter), which keeps thin lines
// crisp at 16 px. The recipes reproduce the icons made by hand for version 0.4.0.
import { Resvg } from "@resvg/resvg-js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateSync, inflateSync } from "node:zlib";

const root = join(import.meta.dirname, "..");
const check = process.argv.includes("--check");
/**
 * How far a pixel may be off, per channel (0 to 255), for --check to accept it. Pixels
 * are compared rather than file bytes: compression can differ between Node versions,
 * and rounding between operating systems, without any visible change.
 */
const TOLERANCE = 2;

interface Icon {
  /** The SVG in store/shared/icons/: "icon-toolbar" (almost edge to edge) or "icon-master" (with a margin). */
  svg: "icon-toolbar" | "icon-master";
  /** Where the PNG goes, from the project root. */
  out: string;
  /** The PNG's width and height. */
  size: number;
  /** The drawing's width and height inside it; the rest is a transparent margin. */
  art: number;
}

const ICONS: Icon[] = [
  // The extension's icons (manifest.json): toolbar, extensions page, store page.
  { svg: "icon-toolbar", out: "public/icons/icon-16.png", size: 16, art: 16 },
  { svg: "icon-toolbar", out: "public/icons/icon-32.png", size: 32, art: 32 },
  { svg: "icon-toolbar", out: "public/icons/icon-48.png", size: 48, art: 46 },
  { svg: "icon-toolbar", out: "public/icons/icon-128.png", size: 128, art: 112 },
  // Store logos, uploaded by hand (store/chrome/listing.md, store/edge/listing.md).
  { svg: "icon-toolbar", out: "store/chrome/icon-128.png", size: 128, art: 100 },
  { svg: "icon-master", out: "store/edge/logo-300.png", size: 300, art: 300 },
];

/** Draws at least this many pixels wide before averaging down. */
const DRAW_AT_LEAST = 1024;

const stale: string[] = [];

for (const icon of ICONS) {
  const svg = readFileSync(join(root, "store/shared/icons", `${icon.svg}.svg`), "utf8");
  const scale = Math.ceil(DRAW_AT_LEAST / icon.art);
  const big = new Resvg(svg, { fitTo: { mode: "width", value: icon.art * scale } }).render();
  if (big.width !== icon.art * scale || big.height !== icon.art * scale) {
    throw new Error(`${icon.svg}.svg must be square: drawn ${big.width} × ${big.height}.`);
  }
  const art = boxDown(big.pixels, big.width, scale);
  const pixels = Buffer.alloc(icon.size * icon.size * 4); // transparent
  const margin = (icon.size - icon.art) / 2;
  if (!Number.isInteger(margin)) throw new Error(`${icon.out}: the margin must be whole pixels.`);
  for (let y = 0; y < icon.art; y++) {
    art.copy(
      pixels,
      ((y + margin) * icon.size + margin) * 4,
      y * icon.art * 4,
      (y + 1) * icon.art * 4,
    );
  }
  if (check) {
    const problem = compare(icon.out, pixels, icon.size);
    if (problem) stale.push(`${icon.out}: ${problem}`);
  } else {
    writeFileSync(join(root, icon.out), encodePng(pixels, icon.size));
    console.log(`${icon.out}: ${icon.size} px from ${icon.svg}.svg`);
  }
}

if (check) {
  if (stale.length > 0) {
    console.error(
      `These icons don't match their SVG in store/shared/icons/:\n  ${stale.join("\n  ")}\n` +
        "Run `npm run icons` and commit the PNGs together with the SVG.",
    );
    process.exit(1);
  }
  console.log(`All ${ICONS.length} icons match their SVG.`);
}

/** Why the PNG at `path` doesn't show `expected`, or undefined if it does. */
function compare(path: string, expected: Buffer, size: number): string | undefined {
  const file = join(root, path);
  if (!existsSync(file)) return "missing";
  const png = decodePng(readFileSync(file));
  if (typeof png === "string") return png;
  if (png.width !== size || png.height !== size) {
    return `is ${png.width} × ${png.height}, should be ${size} × ${size}`;
  }
  let worst = 0;
  for (let i = 0; i < expected.length; i++) {
    worst = Math.max(worst, Math.abs((expected[i] ?? 0) - (png.pixels[i] ?? 0)));
  }
  return worst > TOLERANCE ? `differs by up to ${worst} of 255` : undefined;
}

/**
 * Averages each `scale` × `scale` block of straight (not premultiplied) RGBA pixels into
 * one. Colours are weighted by their opacity, so transparent pixels don't darken edges.
 */
function boxDown(src: Buffer, width: number, scale: number): Buffer {
  const outWidth = width / scale;
  const out = Buffer.alloc(outWidth * outWidth * 4);
  for (let oy = 0; oy < outWidth; oy++) {
    for (let ox = 0; ox < outWidth; ox++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let y = oy * scale; y < (oy + 1) * scale; y++) {
        for (let x = ox * scale; x < (ox + 1) * scale; x++) {
          const i = (y * width + x) * 4;
          const alpha = src[i + 3] ?? 0;
          r += (src[i] ?? 0) * alpha;
          g += (src[i + 1] ?? 0) * alpha;
          b += (src[i + 2] ?? 0) * alpha;
          a += alpha;
        }
      }
      const o = (oy * outWidth + ox) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round(a / (scale * scale));
    }
  }
  return out;
}

/** A plain RGBA PNG with no metadata, so the same input always gives the same file. */
function encodePng(pixels: Buffer, size: number): Buffer {
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    rows[y * (size * 4 + 1)] = 0; // filter: none
    pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits per channel, RGBA, standard compression and filters, no interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Reads an 8-bit RGBA PNG (any of the five row filters, no interlacing) into straight
 * RGBA pixels, or says why it can't. Enough for the PNGs this script writes and most
 * exports from other tools.
 */
function decodePng(file: Buffer): { width: number; height: number; pixels: Buffer } | string {
  if (file.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return "is not a PNG";
  let width = 0;
  let height = 0;
  const data: Buffer[] = [];
  for (let at = 8; at + 8 <= file.length;) {
    const length = file.readUInt32BE(at);
    const type = file.toString("ascii", at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0) {
        return "is not a plain 8-bit RGBA PNG (made by another tool?)";
      }
    } else if (type === "IDAT") {
      data.push(body);
    }
    at += 12 + length;
  }
  const rows = inflateSync(Buffer.concat(data));
  const stride = width * 4;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = rows[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const raw = rows[y * (stride + 1) + 1 + x] ?? 0;
      const left = x >= 4 ? (pixels[y * stride + x - 4] ?? 0) : 0;
      const up = y > 0 ? (pixels[(y - 1) * stride + x] ?? 0) : 0;
      const upLeft = x >= 4 && y > 0 ? (pixels[(y - 1) * stride + x - 4] ?? 0) : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = Math.floor((left + up) / 2);
      else if (filter === 4) predicted = paeth(left, up, upLeft);
      else if (filter !== 0) return `uses an unknown row filter (${filter})`;
      pixels[y * stride + x] = (raw + predicted) & 0xff;
    }
  }
  return { width, height, pixels };
}

function paeth(left: number, up: number, upLeft: number): number {
  const p = left + up - upLeft;
  const toLeft = Math.abs(p - left);
  const toUp = Math.abs(p - up);
  const toUpLeft = Math.abs(p - upLeft);
  if (toLeft <= toUp && toLeft <= toUpLeft) return left;
  return toUp <= toUpLeft ? up : upLeft;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
