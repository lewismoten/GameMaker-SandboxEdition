// The Survey Line, The Spillway and The Bell Loft expanded the 3.0 level list.
import { expect, it } from 'vitest';
import about from '../../games/mountain-next-door/about.json';

it('ships the expanded Mountain level list at major version 4 or later', () => {
  expect(Number(about.version.split('.')[0])).toBeGreaterThanOrEqual(4);
});
