// Tight signs change the spacing of four lines, not a two-block board's capacity.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Book } from './book';
import { buildStarterPalette } from './palette';
import { addSign, linesDown } from './sign';

it.each([false, true])('a two-block board holds four lines and rejects five (tight: %s)', (tight) => {
  expect(linesDown(2, tight)).toBe(4);
  const pal = buildStarterPalette();
  expect(() => addSign(new Book('bbl'), pal, 'four', 'AAAA AAAA AAAA AAAA', 2, 2, tight)).not.toThrow();
  expect(() => addSign(new Book('bbl'), pal, 'five', 'AAAA AAAA AAAA AAAA AAAA', 2, 2, tight)).toThrow('needs 5 lines but the board holds 4');
});

it('documents four lines with closer spacing instead of an extra line', () => {
  const source = readFileSync(new URL('./sign.ts', import.meta.url), 'utf8');
  const comment = source.split('\n').find((line) => line.includes('How many lines fit down'));
  expect(comment).toMatch(/four lines.*closer spacing/i);
  expect(comment).not.toMatch(/one more line|extra line/i);
});
