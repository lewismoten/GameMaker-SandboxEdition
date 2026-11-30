// Count copied replay events so a short lookahead cannot allocate the whole remaining route.
import { expect, it, vi } from 'vitest';
import { encodeKeys, type Walkthrough } from '../src/walkthrough/format';
import { measureCyd } from './cydReplay';

vi.mock('@lewismoten/gamemaker-sandbox-tools/kit/gameSim', () => ({
  TICKS_PER_SECOND: 18,
  GameSim: class {
    scene = 2;
    ended = '';
    ticks = 0;
    game = { scenes: [{}, {}, { files: [] }] };
    isHeld() {
      return false;
    }
    press() {}
    tick() {
      if (++this.ticks === 1000) this.ended = 'won';
    }
  },
}));

it('bounds lookahead event copies by the six-tick horizon on a long route', async () => {
  const walk: Walkthrough = {
    version: 1,
    game: 'fixture',
    rand: { per: 'scene', seed: 1 },
    chapters: [],
    timeline: { fps: 60, frames: 0, chapters: [] },
    segments: [{ scene: 2, keys: encodeKeys(Array.from({ length: 1000 }, () => ({ delta: 1, key: 77 }))) }],
  };
  let copiedEvents = 0;
  const slice = Array.prototype.slice;
  const spy = vi.spyOn(Array.prototype, 'slice').mockImplementation(function (this: unknown[], start?: number, end?: number) {
    const result: unknown[] = slice.call(this, start, end);
    const first = this[0];
    if (first && typeof first === 'object' && 'tick' in first && 'key' in first) copiedEvents += result.length;
    return result;
  });
  try {
    const result = await measureCyd(new Map(), walk, new Set());
    expect(result.ticks).toBe(1000);
    expect(result.metrics.presses).toBe(1000);
    // At one event per tick, the current tick and six upcoming ticks contain at most seven events.
    expect(copiedEvents).toBeLessThanOrEqual(7 * result.ticks);
  } finally {
    spy.mockRestore();
  }
});
