// pngFromRgb writes a valid truecolor PNG: signature, IHDR, one IDAT that inflates back to the
// rows (each with filter 0), IEND, and a correct CRC-32 on every chunk; pngFromRgba writes the
// same layout with alpha (the bytes the trinket renders and badge report used); decodePng reads PNGs back.
import { describe, expect, it } from 'vitest';
import { deflateSync, inflateSync } from 'node:zlib';
import { crc32 } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { crc32 as zipFileCrc } from '../mesh/zipFile';
import { pngFromRgb as viaLaserPreview } from './laserPreview';
import { decodePng, pngFromRgb, pngFromRgba } from './png';
import { encodePng } from '../image/png';
import { toPng } from './dastImage';

function chunk(type: string, data: Uint8Array): number[] {
  const body = Uint8Array.from([...type].map((ch) => ch.charCodeAt(0)).concat([...data]));
  const len = data.length,
    sum = crc32(body);
  return [len >>> 24, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...body, sum >>> 24, (sum >> 16) & 255, (sum >> 8) & 255, sum & 255];
}

function chunks(png: Uint8Array): { type: string; data: Uint8Array; crc: number }[] {
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const out: { type: string; data: Uint8Array; crc: number }[] = [];
  for (let at = 8; at < png.length;) {
    const len = dv.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    out.push({ type, data: png.subarray(at + 8, at + 8 + len), crc: dv.getUint32(at + 8 + len) });
    expect(crc32(png.subarray(at + 4, at + 8 + len))).toBe(out[out.length - 1].crc);
    at += 12 + len;
  }
  return out;
}

describe('browser-safe PNG writers', () => {
  it.each([1, 2, 3])('writes indexed colors and filter-0 rows at scale %i', async (scale) => {
    const pixels = Uint8Array.of(0, 1, 255, 255, 1, 0);
    const palette = new Uint8Array(768);
    palette.set([63, 32, 1], 3);
    palette.set([0, 63, 63], 255 * 3);
    const png = await encodePng({ width: 3, height: 2, pixels, palette }, scale);
    const parts = chunks(png);
    expect(parts.map((p) => p.type)).toEqual(['IHDR', 'PLTE', 'IDAT', 'IEND']);
    expect([...parts[0].data.subarray(8)]).toEqual([8, 3, 0, 0, 0]);
    expect([...parts[1].data.subarray(3, 6)]).toEqual([255, 130, 4]);
    const image = decodePng(png);
    expect([image.w, image.h]).toEqual([3 * scale, 2 * scale]);
    const colors = new Map([
      [0, [0, 0, 0, 255]],
      [1, [255, 130, 4, 255]],
      [255, [0, 255, 255, 255]],
    ]);
    const raw = inflateSync(parts[2].data);
    for (let y = 0; y < image.h; y++) {
      expect(raw[y * (image.w + 1)]).toBe(0);
      for (let x = 0; x < image.w; x++) {
        const index = pixels[Math.floor(y / scale) * 3 + Math.floor(x / scale)];
        expect(raw[y * (image.w + 1) + x + 1]).toBe(index);
        expect([...image.data.subarray((y * image.w + x) * 4, (y * image.w + x + 1) * 4)]).toEqual(colors.get(index));
      }
    }
  });

  it.each([1, 2, 3])('writes true-color pixels and filter-0 rows at scale %i', async (scale) => {
    const px = Uint32Array.of(0, 0xffffff, 0x123456, 0xff0000, 0x00ff00, 0x0000ff);
    const png = await toPng({ w: 3, h: 2, px }, scale);
    const parts = chunks(png);
    expect(parts.map((p) => p.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    expect([...parts[0].data.subarray(8)]).toEqual([8, 2, 0, 0, 0]);
    const image = decodePng(png);
    expect([image.w, image.h]).toEqual([3 * scale, 2 * scale]);
    const raw = inflateSync(parts[1].data);
    for (let y = 0; y < image.h; y++) {
      expect(raw[y * (image.w * 3 + 1)]).toBe(0);
      for (let x = 0; x < image.w; x++) {
        const color = px[Math.floor(y / scale) * 3 + Math.floor(x / scale)];
        const rgb = [color >> 16, (color >> 8) & 255, color & 255];
        expect([...raw.subarray(y * (image.w * 3 + 1) + x * 3 + 1, y * (image.w * 3 + 1) + x * 3 + 4)]).toEqual(rgb);
        expect([...image.data.subarray((y * image.w + x) * 4, (y * image.w + x + 1) * 4)]).toEqual([...rgb, 255]);
      }
    }
  });
});

describe('pngFromRgb', () => {
  it('writes the rows back losslessly with checked chunks', () => {
    const [w, h] = [3, 2];
    const rgb = Uint8Array.from({ length: w * h * 3 }, (_, i) => (i * 37) & 255);
    const png = pngFromRgb(w, h, rgb);
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const parts = chunks(png);
    expect(parts.map((p) => p.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    const head = new DataView(parts[0].data.buffer, parts[0].data.byteOffset, 13);
    expect([head.getUint32(0), head.getUint32(4), parts[0].data[8], parts[0].data[9]]).toEqual([w, h, 8, 2]);
    const raw = inflateSync(parts[1].data);
    expect(raw.length).toBe((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) {
      expect(raw[y * (w * 3 + 1)]).toBe(0);
      expect([...raw.subarray(y * (w * 3 + 1) + 1, (y + 1) * (w * 3 + 1))]).toEqual([...rgb.subarray(y * w * 3, (y + 1) * w * 3)]);
    }
  });

  it('is the same function under its old kit/laserPreview name', () => {
    expect(viaLaserPreview).toBe(pngFromRgb);
  });
});

describe('pngFromRgba', () => {
  it('writes color type 6 with filter-0 rows at zlib default level, byte for byte', () => {
    const [w, h] = [3, 2];
    const rgba = Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 41 + 3) & 255);
    const raw: number[] = [];
    for (let y = 0; y < h; y++) raw.push(0, ...rgba.subarray(y * w * 4, (y + 1) * w * 4));
    const want = [
      ...[137, 80, 78, 71, 13, 10, 26, 10],
      ...chunk('IHDR', Uint8Array.of(0, 0, 0, w, 0, 0, 0, h, 8, 6, 0, 0, 0)),
      ...chunk('IDAT', deflateSync(Uint8Array.from(raw))),
      ...chunk('IEND', new Uint8Array(0)),
    ];
    expect([...pngFromRgba(w, h, rgba)]).toEqual(want);
  });

  it('reads back through decodePng with its alpha intact', () => {
    const [w, h] = [4, 3];
    const rgba = Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 29 + 11) & 255);
    const image = decodePng(pngFromRgba(w, h, rgba));
    expect([image.w, image.h]).toEqual([w, h]);
    expect([...image.data]).toEqual([...rgba]);
  });
});

describe('mesh/zipFile crc32', () => {
  it('is the archives package CRC-32 (standard check value)', () => {
    expect(zipFileCrc).toBe(crc32);
    expect(zipFileCrc(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});

describe('decodePng', () => {
  it('reads pngFromRgb output back as opaque RGBA', () => {
    const [w, h] = [5, 3];
    const rgb = Uint8Array.from({ length: w * h * 3 }, (_, i) => (i * 53 + 7) & 255);
    const image = decodePng(pngFromRgb(w, h, rgb));
    expect([image.w, image.h]).toEqual([w, h]);
    for (let i = 0; i < w * h; i++) expect([...image.data.subarray(i * 4, i * 4 + 4)]).toEqual([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255]);
  });

  it('undoes every row filter and applies palette transparency', () => {
    // 2x5 palette picture, one row per filter type (None, Sub, Up, Average, Paeth).
    const head = Uint8Array.of(0, 0, 0, 2, 0, 0, 0, 5, 8, 3, 0, 0, 0);
    const want = [0, 1, 1, 2, 2, 0, 3, 1, 0, 3];
    const raw: number[] = [];
    for (let y = 0; y < 5; y++) {
      const row = want.slice(y * 2, y * 2 + 2);
      const up = y ? want.slice(y * 2 - 2, y * 2) : [0, 0];
      const enc = row.map((v, x) => {
        const a = x ? row[x - 1] : 0,
          b = up[x],
          c = x && y ? up[x - 1] : 0;
        const pa = Math.abs(b - c),
          pb = Math.abs(a - c),
          pc = Math.abs(a + b - 2 * c);
        const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][y];
        return (v - pred) & 255;
      });
      raw.push(y, ...enc);
    }
    const plte = Uint8Array.of(10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120);
    const png = Uint8Array.from([
      137,
      80,
      78,
      71,
      13,
      10,
      26,
      10,
      ...chunk('IHDR', head),
      ...chunk('PLTE', plte),
      ...chunk('tRNS', Uint8Array.of(0, 128)),
      ...chunk('IDAT', deflateSync(Uint8Array.from(raw))),
      ...chunk('IEND', new Uint8Array(0)),
    ]);
    const image = decodePng(png);
    const alpha = [0, 128, 255, 255];
    expect([...image.data]).toEqual(want.flatMap((k) => [plte[k * 3], plte[k * 3 + 1], plte[k * 3 + 2], alpha[k]]));
  });

  it('refuses 16-bit pictures', () => {
    const png = pngFromRgb(1, 1, Uint8Array.of(1, 2, 3));
    png[24] = 16; // IHDR bit depth
    expect(() => decodePng(png)).toThrow(/depth 16/);
  });

  it('refuses interlaced pictures instead of treating Adam7 passes as rows', () => {
    // A 2x2 Adam7 RGB image has passes 1 (top left), 6 (top right) and 7 (bottom row).
    const head = Uint8Array.of(0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 1);
    const raw = Uint8Array.of(0, 10, 20, 30, 0, 40, 50, 60, 0, 70, 80, 90, 100, 110, 120);
    const png = Uint8Array.from([
      137,
      80,
      78,
      71,
      13,
      10,
      26,
      10,
      ...chunk('IHDR', head),
      ...chunk('IDAT', deflateSync(raw)),
      ...chunk('IEND', new Uint8Array(0)),
    ]);
    expect(chunks(png)[0].data[12]).toBe(1);
    expect(() => decodePng(png)).toThrow(/interlace/i);
  });
});
