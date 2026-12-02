// Lightning's level 1 keeps its thunder sign whole beside the hill, and the manual describes the bolt where it is laid.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MLEN } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { ORIGIN } from '../../kit/starter/map';
import { buildLevels, GROUND } from './levels';

it('keeps the thunder sign tiles clear of the hill', () => {
  const { map, book } = buildLevels().levels[0];
  const names = [...book.index.keys()];
  const at = (x: number, y: number) => String(names[map.map.blocks[(y + ORIGIN) * MLEN + x + ORIGIN]]);
  const sign = [] as string[];
  for (let y = 0; y < GROUND; y++) for (let x = 0; x < 20; x++) if (at(x, y).startsWith('micro')) sign.push(`${x},${y}`);
  expect(sign).toHaveLength(4); // the 2x2 plaque stack and its post, none replaced by hill tiles
  for (let y = 0; y < GROUND; y++) for (let x = 0; x < 44; x++) if (at(x, y).startsWith('hill')) expect(x).toBeGreaterThan(19);
});

it('manual says the bolt reaches the ground beside the hill, not the hilltop', () => {
  const text = readFileSync(new URL('../manual.json', import.meta.url), 'utf8');
  expect(text).not.toMatch(/hilltop|strikes a far hill/);
  expect(text).not.toMatch(/down to the hill/);
});
