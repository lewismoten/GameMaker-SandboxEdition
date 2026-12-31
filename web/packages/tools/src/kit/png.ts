// A tiny PNG writer for design previews of block sheets, maps and screens (never part of a
// game disk): indexed pixels through a 6-bit VGA palette, scaled up by whole pixels, with
// clear pixels (255) shown as a gray checkerboard, plain 24-bit RGB bytes (pngFromRgb) or 8-bit
// RGBA bytes (pngFromRgba); all write filter-0 rows in one IDAT at zlib's default level.
// decodePng reads simple PNGs back to RGBA. Used by the games' tools/ scripts and web/scripts.
import { crc32 as crc } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { deflateSync, inflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { Pixels } from './pixels';

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
  return out;
}

/** Writes an indexed picture through a 6-bit VGA palette, scaled up `s` times. */
export function writePng(file: string, p: Pixels, pal: Uint8Array, s = 1): void {
  const w = p.w * s;
  const h = p.h * s;
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const c = p.px[Math.floor(y / s) * p.w + Math.floor(x / s)];
      const o = y * (w * 3 + 1) + 1 + x * 3;
      if (c === 255) {
        const k = ((x >> 3) + (y >> 3)) & 1 ? 200 : 160;
        raw[o] = raw[o + 1] = raw[o + 2] = k;
      } else for (let i = 0; i < 3; i++) raw[o + i] = (pal[c * 3 + i] << 2) | (pal[c * 3 + i] >> 4);
    }
  }
  writeFileSync(file, pngBytes(w, h, 2, raw));
}

/** Signature, IHDR (8 bits, the given color type), one IDAT of the filtered rows `raw`, IEND. */
function pngBytes(w: number, h: number, colorType: 2 | 6, raw: Uint8Array): Uint8Array {
  const head = new Uint8Array(13);
  const dv = new DataView(head.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  head[8] = 8;
  head[9] = colorType;
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Packs `bpp`-byte pixels row by row, each row behind a filter-0 byte. */
function filterNone(w: number, h: number, bpp: number, px: Uint8Array): Uint8Array {
  const stride = w * bpp;
  const raw = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y++) raw.set(px.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return raw;
}

/** A truecolor PNG from RGB bytes, `w` x `h` pixels, 3 bytes each, row by row. */
export function pngFromRgb(w: number, h: number, rgb: Uint8Array): Uint8Array {
  return pngBytes(w, h, 2, filterNone(w, h, 3, rgb));
}

/** A truecolor PNG with alpha from RGBA bytes, `w` x `h` pixels, 4 bytes each, row by row. */
export function pngFromRgba(w: number, h: number, rgba: Uint8Array): Uint8Array {
  return pngBytes(w, h, 6, filterNone(w, h, 4, rgba));
}

/** 8-bit RGBA pixels, row by row. */
export interface RgbaRaster {
  w: number;
  h: number;
  data: Uint8Array;
}

/**
 * Reads an 8-bit PNG (gray, RGB, palette with tRNS, or RGBA; not interlaced) into RGBA.
 * Chunk CRCs are not checked. Throws on interlaced input or any other bit depth or color type.
 */
export function decodePng(bytes: Uint8Array): RgbaRaster {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let w = 0,
    h = 0,
    type = 0,
    depth = 0,
    interlace = 0,
    plte: Uint8Array = new Uint8Array(0),
    trns: Uint8Array = new Uint8Array(0);
  const idat: Uint8Array[] = [];
  for (let p = 8; p < bytes.length;) {
    const len = dv.getUint32(p),
      name = String.fromCharCode(...bytes.subarray(p + 4, p + 8)),
      body = bytes.subarray(p + 8, p + 8 + len);
    if (name === 'IHDR') [w, h, depth, type, interlace] = [dv.getUint32(p + 8), dv.getUint32(p + 12), bytes[p + 16], bytes[p + 17], bytes[p + 20]];
    else if (name === 'PLTE') plte = body;
    else if (name === 'tRNS') trns = body;
    else if (name === 'IDAT') idat.push(body);
    p += 12 + len;
  }
  if (depth !== 8 || ![0, 2, 3, 6].includes(type)) throw new Error(`Unsupported PNG (depth ${depth}, type ${type})`);
  if (interlace !== 0) throw new Error(`Unsupported PNG interlace method ${interlace}`);
  const bpp = { 0: 1, 2: 3, 3: 1, 6: 4 }[type as 0 | 2 | 3 | 6];
  const zipped = new Uint8Array(idat.reduce((n, b) => n + b.length, 0));
  idat.reduce((at, b) => (zipped.set(b, at), at + b.length), 0);
  const raw = inflateSync(zipped);
  const stride = w * bpp,
    px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const cur = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? px[y * stride + i - bpp] : 0,
        b = y ? px[(y - 1) * stride + i] : 0,
        c = i >= bpp && y ? px[(y - 1) * stride + i - bpp] : 0;
      const pa = Math.abs(b - c),
        pb = Math.abs(a - c),
        pc = Math.abs(a + b - 2 * c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[y * stride + i] = (cur + [0, a, b, (a + b) >> 1, paeth][f]) & 255;
    }
  }
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (type === 3) {
      const k = px[i];
      data.set([plte[k * 3], plte[k * 3 + 1], plte[k * 3 + 2], k < trns.length ? trns[k] : 255], o);
    } else if (type === 0) data.set([px[i], px[i], px[i], 255], o);
    else if (type === 2) data.set([px[i * 3], px[i * 3 + 1], px[i * 3 + 2], 255], o);
    else data.set(px.subarray(i * 4, i * 4 + 4), o);
  }
  return { w, h, data };
}

/** A sheet of 20x20 blocks, `cols` across, with a 2 pixel gap. */
export function blockSheet(blocks: { pixels: Uint8Array }[], cols = 16, bg = 0): Pixels {
  const rows = Math.ceil(blocks.length / cols);
  const sheet = new Pixels(cols * 22, rows * 22, bg);
  blocks.forEach((b, i) => {
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) sheet.set((i % cols) * 22 + x, Math.floor(i / cols) * 22 + y, b.pixels[y * 20 + x]);
  });
  return sheet;
}
