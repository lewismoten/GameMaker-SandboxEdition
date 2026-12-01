// The same foreground can be drawn on sky or transparent padding.
import { expect, it } from 'vitest';
import { requireForeground, shapeDifference } from './blockInk';

it('counts only changes in foreground coverage', () => {
  const sky = 7;
  const a = new Uint8Array(400).fill(sky);
  const b = new Uint8Array(400).fill(255);
  a[42] = b[42] = 3;
  expect(shapeDifference(a, b, sky)).toBe(0);
  b[42] = 255;
  expect(shapeDifference(a, b, sky)).toBe(1 / 400);
});

it('identifies a lesson block with no foreground before scoring the pair', () => {
  const sky = 7;
  const plate = new Uint8Array(400).fill(sky);
  plate.fill(3, 0, 200);
  const hazard = new Uint8Array(400).fill(255);
  expect(() => requireForeground('spikeRed', hazard, sky)).toThrow('spikeRed');
  expect(() => requireForeground('plateStripe', plate, sky)).not.toThrow();
  expect(() => requireForeground('plateStripe', new Uint8Array(400).fill(sky), sky)).toThrow('plateStripe');
});
