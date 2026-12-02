// The manual must not say the three big fireworks differ only in their pictures: their paths and waits differ too.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BIGS } from '../src/monsters';

it('the manual does not claim only the pictures differ', () => {
  expect(new Set(BIGS.map((b) => `${b.fall}/${b.wait}`)).size).toBeGreaterThan(1);
  const manual = readFileSync(new URL('../manual.json', import.meta.url), 'utf8');
  expect(manual).not.toMatch(/ONLY THE PICTURES DIFFER/i);
  expect(manual).not.toMatch(/ALL THREE WORK THE SAME/i);
});
