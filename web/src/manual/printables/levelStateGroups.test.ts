// Compare the printable groups in disk order so a changed merge shows every affected game.
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { levelStateGroups } from '../../../scripts/levelStateGroups';
import expected from './levelStateGroups.json';

it('keeps the recorded Level Map groups for every disk with levels', { timeout: 120_000 }, () => {
  // Pictures and Cartoons stays 2 | 3 | 4: its rooms change both map and block set and fall below the 99% match.
  expect(levelStateGroups(join(__dirname, '../../../../games'))).toEqual(expected);
});
