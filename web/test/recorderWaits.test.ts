// Tests: demo playback through screens that read keys — DOS recordings count GetKey
// polls during those screens (Nebula's demo.rec has gaps of 26058 and 39455 polls).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Recorder } from '@lewismoten/gamemaker-sandbox-engine/engine/recorder';
import { serializeRecording } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';

const nebula = new Uint8Array(readFileSync(join(__dirname, '../../cd/gameware/nebula/demo.rec')));

function hostGlobals() {
  return ['performance', 'window', 'requestAnimationFrame', 'cancelAnimationFrame', '__headless'].map((key) =>
    Object.getOwnPropertyDescriptor(globalThis, key),
  );
}

describe('demo playback across key-reading screens', () => {
  it('treats a DOS recording as counting waits and catches up after a screen', () => {
    const r = new Recorder();
    r.initPlayback(nebula);
    expect(r.countsWaits).toBe(true);
    // the first two keys come during play (ticks 8 and 21)
    const early: number[] = [];
    for (let i = 0; i < 30; i++) early.push(...r.doPlayback());
    expect(early).toEqual([71, 199]);
    // the exit animation polls a while, then ends: the three Enters it took are caught up
    r.advanceWait(5000);
    expect(r.finishWait()).toEqual([28, 28, 28]);
    // play then continues with End twelve ticks later
    const next: number[] = [];
    for (let i = 0; i < 12; i++) next.push(...r.doPlayback());
    expect(next).toEqual([79]);
  });

  it('leaves tick-counted recordings (made in this port) alone during waits', () => {
    const r = new Recorder();
    r.initPlayback(
      serializeRecording([
        { delta: 5, key: 72 },
        { delta: 40, key: 200 },
      ]),
    );
    expect(r.countsWaits).toBe(false);
    expect(r.advanceWait(100000)).toEqual([]);
    expect(r.finishWait()).toEqual([]);
  });

  it('gives the key screen of a tick-counted recording one poll at a time (DropBloc taking Enter)', () => {
    const r = new Recorder();
    r.initPlayback(
      serializeRecording([
        { delta: 5, key: 32 },
        { delta: 1, key: 28 },
      ]),
    );
    const keys: number[] = [];
    for (let i = 0; i < 5; i++) keys.push(...r.doPlayback());
    expect(keys).toEqual([32]);
    expect(r.pollOnce()).toEqual([28]);
    expect(r.pollOnce()).toEqual([]);
  });

  it("Linear Volume's own demo plays past its drop screen (it once waited for Enter forever)", async () => {
    const { loadCdGame, runHeadless } = await import('../../games/kit/cdDemos/headless');
    const before = hostGlobals();
    const random = Math.random;
    let ticks = 0;
    await runHeadless(loadCdGame('gameware', 'volume'), 'volume.gam', {
      maxTicks: 160,
      onTick: () => void ticks++,
    });
    expect(ticks).toBeGreaterThanOrEqual(160);
    expect(hostGlobals()).toEqual(before);
    expect(Math.random).toBe(random);
  }, 60000);

  it('releases the queued frame and restores the host if a game fails to start', async () => {
    const { loadCdGame, runHeadless } = await import('../../games/kit/cdDemos/headless');
    const before = hostGlobals();
    const random = Math.random;
    vi.useFakeTimers({ toFake: ['setImmediate', 'clearImmediate'] });
    try {
      await expect(runHeadless(loadCdGame('gameware', 'volume'), 'missing.gam', {})).rejects.toThrow('Missing missing.gam');
      expect(vi.getTimerCount()).toBe(0);
      expect(hostGlobals()).toEqual(before);
      expect(Math.random).toBe(random);
    } finally {
      vi.useRealTimers();
    }
  });
});
