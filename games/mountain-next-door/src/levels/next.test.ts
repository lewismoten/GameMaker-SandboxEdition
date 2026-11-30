// Keep the house placement note in step with the two roof tiles it describes.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { roof } from '../art/land';
import { buildMountainPalette } from '../palette';

it('describes roofF as the uncapped filler beneath the ridge', () => {
  const pal = buildMountainPalette();
  const cap = pal.c('brick', 4);
  const ridge = roof(pal, 'M');
  const filler = roof(pal, 'F');
  expect(ridge.px.slice(0, ridge.w).every((color) => color === cap)).toBe(true);
  expect(filler.px.slice(0, filler.w)).not.toContain(cap);

  const source = readFileSync(new URL('./next.ts', import.meta.url), 'utf8');
  const note = source.match(/\/\/ ([^\n]+)\n\s*m\.set\(x, GROUND - 4,/)?.[1];
  expect(note).toMatch(/roofF.*uncapped.*ridge/i);
});
