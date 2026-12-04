// A tiny PNG writer for design previews of block sheets, maps and screens (never part of a
// game disk): indexed pixels through a 6-bit VGA palette, scaled up by whole pixels, with
// clear pixels (255) shown as a gray checkerboard, or plain 24-bit RGB bytes (pngFromRgb).
// Used by the games' tools/ scripts.
import { crc32 as crc } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { deflateSync } from 'node:zlib';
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
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const sig = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((n, x) => n + x.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const x of parts) {
    out.set(x, o);
    o += x.length;
  }
  writeFileSync(file, out);
}

/** A truecolor PNG from RGB bytes, `w` x `h` pixels, 3 bytes each, row by row. */
export function pngFromRgb(w: number, h: number, rgb: Uint8Array): Uint8Array {
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  const head = new Uint8Array(13);
  const dv = new DataView(head.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  head[8] = 8;
  head[9] = 2;
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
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
