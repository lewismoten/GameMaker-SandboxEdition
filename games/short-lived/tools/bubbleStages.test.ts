// The demo check must see every shrinking stage of the bubble, in order.
import { expect, it } from 'vitest';
import { bubbleStagesProblem } from './bubbleStages';

it('rejects a bubble that skips both shrinking stages', () => {
  expect(bubbleStagesProblem([[4], [3], []])).toMatch(/never saw monster 7, 8/);
});

it('rejects stages out of order', () => {
  expect(bubbleStagesProblem([[4], [8], [7], [3], []])).toMatch(/monster 8 appeared before monster 7/);
});

it('rejects a bubble left at the end', () => {
  expect(bubbleStagesProblem([[4], [7], [8], [3], [8]])).toMatch(/still there/);
});

it('accepts whole, mid, small, then the sparkle', () => {
  expect(bubbleStagesProblem([[], [4], [4], [7], [8], [3], []])).toBeNull();
});
