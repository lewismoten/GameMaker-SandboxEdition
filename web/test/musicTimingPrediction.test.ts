// Keep the P1 falsification procedure tied to its absolute prediction.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('P1 checks each run against the absolute tempo and accounts for uncertainty', () => {
  const doc = readFileSync(new URL('../../docs/research/playgame-music-timing.md', import.meta.url), 'utf8');
  const p1 = doc.split('\n').find((line) => line.startsWith('| P1 |'));
  expect(p1).toMatch(/any run.*0\.6%.*uncertainty/i);
  expect(doc).toMatch(/uncertainty interval.*entirely outside.*falsif/i);
  expect(doc).toMatch(/overlap.*inconclusive/i);
});
