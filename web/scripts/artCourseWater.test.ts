// Compare the water tiles in the PNG that ships with the block animation lesson.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { decodePng } from '@lewismoten/gamemaker-sandbox-tools/kit/png';

it('moves the top frames five pixels left and tiles the first frame across the bottom', () => {
  const image = decodePng(readFileSync(new URL('../src/artCourses/figures/anim-water.png', import.meta.url)));
  const pixels = Buffer.from(image.data);
  const scale = 4;
  const tile = 20 * scale;
  const row = (x: number, y: number, width: number) => {
    const offset = (y * image.w + x) * 4;
    return pixels.subarray(offset, offset + width * 4);
  };

  expect(image.w).toBe(6 * tile);
  for (let y = 0; y < tile; y++) {
    const first = row(0, y, tile);
    for (let frame = 1; frame < 4; frame++) {
      const split = frame * 5 * scale;
      const x = frame * 24 * scale;
      expect(row(x, y, tile - split).equals(first.subarray(split * 4))).toBe(true);
      expect(row(x + tile - split, y, split).equals(first.subarray(0, split * 4))).toBe(true);
    }
    for (let x = 0; x < image.w; x += tile) {
      expect(row(x, image.h - tile + y, tile).equals(first), `bottom tile at x=${x}, row ${y}`).toBe(true);
    }
  }
});
