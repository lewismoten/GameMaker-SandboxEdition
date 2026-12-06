// Replay guards in runGame (engine/game.ts): while a demo plays back (rec.playing), the engine never
// tells the host about touches (tin hearts) or the end of play (scores, plays, achievements).
// A live player's run is the control: the same game and the same coin do fire both.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameFiles } from '../project/files';
import { testGame } from '../editor/check/testGame';
import { serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { serializeRecording } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import { headlessCanvas, WalkAudio } from '../walkthrough/runtime';
import { GameAborted, Machine } from '@lewismoten/gamemaker-sandbox-engine/engine/machine';
import { simKeyPress } from '@lewismoten/gamemaker-sandbox-engine/engine/keys';
import { runGame, type RunOptions } from '@lewismoten/gamemaker-sandbox-engine/engine/game';
import type { Session } from '@lewismoten/gamemaker-sandbox-engine/engine/scene';
import { playAchievements } from '../achievements';
import { achievementsWritten, forgetForTests, loadAchievements } from '../achievements/store';

vi.mock('../project/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../project/storage')>()),
  loadSaveData: async () => ({}),
  writeSaveFile: async () => {},
}));

// prettier-ignore
const ROWS = [
  '##############################',
  '#............................#',
  '#.Sc..........................E#',
  '##############################',
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      postMessage = vi.fn();
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

class TestMachine extends Machine {
  time = 0;
  override now(): number {
    return this.time;
  }
}

/** Right arrow held across the coin, then Esc: the demo quits play. */
const DEMO = serializeRecording([
  { delta: 10, key: 0x4d },
  { delta: 30, key: 0xcd },
  { delta: 10, key: 0x01 },
  { delta: 1, key: 0x81 },
]);

async function play(opts: RunOptions, live = false, total = 900) {
  const t = testGame(ROWS);
  t.game.scenes[0].files[11] = 'demo.rec';
  t.files.set('test.gam', serializeGame(t.game));
  t.files.set('demo.rec', DEMO);
  const m = new TestMachine(headlessCanvas(), new GameFiles(t.files), new WalkAudio(), { frames: 'manual', input: false });
  let frames = 0;
  const touched: unknown[][] = [];
  const ends: unknown[][] = [];
  let playing: boolean | undefined;
  let session: Session | undefined;
  const scenes: number[] = [];
  const ended = runGame(m, 'test.gam', {
    ...opts,
    onFrame: (w) => {
      if (!live) return;
      frames++;
      if (frames === 5) simKeyPress(w, 0x4d); // right arrow, into the coin
      if (frames === 20) simKeyPress(w, 0xcd);
      if (frames === 60) simKeyPress(w, 0x01); // Esc
    },
    onTouched: (...a) => {
      touched.push(a);
      opts.onTouched?.(...a);
    },
    onPlayEnd: (...a) => {
      ends.push(a);
      opts.onPlayEnd?.(...a);
    },
    onSession: (s) => {
      session = s;
      const was = s.onScene;
      s.onScene = (n) => {
        playing ??= s.rec.playing;
        scenes.push(n);
        was?.(n);
      };
      opts.onSession?.(s);
    },
  }).catch((error: unknown) => {
    if (m.aborted && error instanceof GameAborted) return;
    return { error };
  });
  for (let frame = 0; frame < total; frame++) {
    m.time += 1000 / 60;
    m.presentFrame(false);
    await vi.advanceTimersByTimeAsync(1000 / 60);
  }
  m.destroy();
  const failure = await ended;
  if (failure) throw failure.error;
  return { touched, ends, playing, scenes, session };
}

describe('replay guards in runGame', () => {
  it('control: a live player touching a coin and quitting is reported', async () => {
    const r = await play({ record: true }, true);
    expect(r.playing).toBe(false);
    expect(r.touched.length).toBeGreaterThan(0);
    expect(r.ends.length).toBe(1);
  });

  it('a demo playback never reports a touch', async () => {
    const r = await play({ playback: DEMO });
    expect(r.playing).toBe(true);
    expect(r.touched).toEqual([]);
  });

  it('a demo playback never reports the end of play', async () => {
    const r = await play({ playback: DEMO });
    expect(r.playing).toBe(true);
    expect(r.ends).toEqual([]);
  });

  it('plays the idle menu demo across the coin without crediting the visitor', async () => {
    const r = await play({
      ...playAchievements('project:test', 'web'),
      player: { 'timing.menu.idleSeconds': 1 },
    });
    expect(r.session?.ci.score).toBe(10);
    expect(r.session?.rec.halted).toBe(true); // reached the high-score screen
    expect(r.playing).toBe(true);
    expect(r.touched).toEqual([]);
    expect(r.ends).toEqual([]);
    expect((await loadAchievements()).unlocked).toEqual({});
  });

  it('awards play-first for a live level, but not for the same recorded level', async () => {
    forgetForTests();
    await loadAchievements();
    const demo = await play({ playback: DEMO, ...playAchievements('project:test', 'web') });
    expect(demo.playing).toBe(true);
    expect(demo.scenes).toContain(2);
    expect((await loadAchievements()).unlocked['play-first']).toBeUndefined();

    const live = await play({ record: true, ...playAchievements('project:test', 'web') }, true);
    expect(live.playing).toBe(false);
    expect(live.scenes).toContain(2);
    expect((await loadAchievements()).unlocked['play-first']).toBeDefined();
    await achievementsWritten();
    forgetForTests();
  });
});
