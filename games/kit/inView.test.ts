// The in-view check's rectangles: a parsed --rect is four finite integers with a positive width
// and height, and a malformed rectangle never counts as in view.
import { expect, it } from 'vitest';
import type { World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import { parseCellRect, rectInView } from './inView';

const world = { mx: 0, my: 0, scroll: { nx: 0, ny: 0, littleShiftx: 0, littleShifty: 0 } } as unknown as World;

it('parses four integers with positive width and height', () => {
  expect(parseCellRect('2,3,4,1')).toEqual([2, 3, 4, 1]);
});

it.each(['16,0,-1,0', '0,0,0,1', '0,0,1,0', '0,0,1', '0,0,1,1,1', '0,0,1.5,1', '0,0,x,1', '0,0,Infinity,1', ',0,1,1'])('rejects --rect %s', (s) => {
  expect(() => parseCellRect(s)).toThrow(/--rect/);
});

it('never counts an empty or negative rectangle as in view', () => {
  expect(() => rectInView(world, [16, 0, -1, 0])).toThrow();
  expect(rectInView(world, [0, 0, 1, 1])).toBe(true);
});
