// pngFromRgb writes a valid truecolor PNG: signature, IHDR, one IDAT that inflates back to the
// rows (each with filter 0), IEND, and a correct CRC-32 on every chunk.
import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { crc32 } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { crc32 as zipFileCrc } from '../mesh/zipFile';
import { pngFromRgb as viaLaserPreview } from './laserPreview';
import { pngFromRgb } from './png';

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

describe('mesh/zipFile crc32', () => {
  it('is the archives package CRC-32 (standard check value)', () => {
    expect(zipFileCrc).toBe(crc32);
    expect(zipFileCrc(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});
