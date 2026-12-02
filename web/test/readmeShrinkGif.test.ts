// Checks that the tools README documents shrinkGif's real result shape (an object, not bytes).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('tools README documents that shrinkGif returns an object with bytes', () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../packages/tools/README.md'), 'utf8');
  expect(text).toContain('result.bytes');
  expect(text).toMatch(/`shrinkGif` returns `undefined`/);
});
