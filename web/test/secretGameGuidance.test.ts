// Keep the contributor rule consistent with the catalog's per-game reveal.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps undiscovered games secret and permits their earned catalog reveal', () => {
  const guide = readFileSync(new URL('../../AGENTS.md', import.meta.url), 'utf8');
  const rule = guide.split('- **Secret games:**')[1]?.split(/^\S/m)[0].replace(/\s+/g, ' ');
  expect(rule).toMatch(/until[^.]*named, counted, linked or hinted at/i);
  expect(rule).toMatch(/once[^.]*gate opens[^.]*catalog may show/i);
});
