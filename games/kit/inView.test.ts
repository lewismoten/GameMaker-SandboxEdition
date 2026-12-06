// The in-view check's rectangles: a parsed --rect is four finite integers with a positive width
// and height, and a malformed rectangle never counts as in view.
import { expect, it } from 'vitest';
import type { World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import { parseCellRect, rectInView, type CellRect } from './inView';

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

it.each([
  [-1, 0],
  [100, 0],
  [0, -1],
  [0, 100],
])('rejects an off-map starting cell (%i, %i)', (x, y) => {
  const rect: CellRect = [x, y, 1, 1];
  expect(() => parseCellRect(rect.join(','))).toThrow(/starting cell/);
  expect(() => rectInView(world, rect)).toThrow(/starting cell/);
});

it('sees a meter whose cells cross both seams', () => {
  expect(rectInView({ ...world, mx: 98, my: 98 }, [99, 99, 2, 2])).toBe(true);
});

it.each([
  { mx: 98, my: 0, rect: [1, 2, 5, 1] },
  { mx: 0, my: 99, rect: [2, 2, 5, 1] },
  { mx: 98, my: 99, rect: [1, 2, 5, 1] },
])('sees a whole meter across map wrap at ($mx, $my)', ({ mx, my, rect }) => {
  const wrapped = { ...world, mx, my, scroll: { nx: 8, ny: 16, littleShiftx: 2, littleShifty: 2 } } as World;
  expect(rectInView(wrapped, rect as [number, number, number, number])).toBe(true);
});

it('still rejects meters cropped by the scrolling view after map wrap', () => {
  const wrapped = { ...world, mx: 99, my: 99, scroll: { ...world.scroll, littleShiftx: 1, littleShifty: 1 } };
  expect(rectInView(wrapped, [99, 1, 1, 1])).toBe(false);
  expect(rectInView(wrapped, [1, 99, 1, 1])).toBe(false);
  expect(rectInView(wrapped, [14, 1, 2, 1])).toBe(false);
});

it('accepts a wrapped meter flush with the crop and rejects one more pixel on either axis', () => {
  const scroll = { ...world.scroll, nx: 8, ny: 4 };
  const wrapped = { ...world, mx: 99, my: 99, scroll };
  const meter: CellRect = [14, 8, 1, 1];
  expect(rectInView(wrapped, meter)).toBe(true);
  expect(rectInView({ ...wrapped, scroll: { ...scroll, nx: 4, littleShiftx: 3 } }, meter)).toBe(false);
  expect(rectInView({ ...wrapped, scroll: { ...scroll, ny: 0, littleShifty: 3 } }, meter)).toBe(false);
});
