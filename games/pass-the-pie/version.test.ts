// The six levels added to the seven-level 3.x edition require a major version bump.
import { expect, it } from 'vitest';
import about from './about.json';

it('gives the expanded Pass the Pie a major version above 3', () => {
  expect(Number(about.version.split('.')[0])).toBeGreaterThan(3);
});
