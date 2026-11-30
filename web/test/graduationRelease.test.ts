// Ceremony updates stay in the Pages notes when pending fragments are cut into a release.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { readFragments, withPendingNotes } from '../scripts/release/fragments';

it('describes the gowned friends in the graduation aisle as a Pages change', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const notes = withPendingNotes(readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8'), readFragments(root, 'pages'));
  const changed = notes
    .split('### Changed')
    .slice(1)
    .map((section) => section.split(/\n#{2,3} /)[0])
    .join('\n');
  expect(changed).toMatch(/^- .*graduation.*gown.*aisle.*$/im);
});
