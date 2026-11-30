// The host checker must dispatch the same keys as the player across scene links.
import { afterEach, expect, it, vi } from 'vitest';
import { encodeKeys, type Walkthrough } from '../src/walkthrough/format';
import { SegmentRecorder } from '../src/walkthrough/runtime';

const originalArgs = process.argv;
const fixture = vi.hoisted(() => ({
  walk: {} as Walkthrough,
  entries: new Map<number, number>(),
  files: new Map<string, string>(),
}));

vi.mock('node:fs', () => ({
  readFileSync: () => JSON.stringify(fixture.walk),
  writeFileSync: (path: string, text: string) => fixture.files.set(path, text),
}));
vi.mock('node:child_process', () => ({
  execFileSync: (file: string) => Buffer.from(file.endsWith('hosttest') ? fixture.files.get('.tmp/pocket-host/fixture/expected.txt')! + 'Z 0 0\n' : ''),
  spawnSync: vi.fn(),
}));
vi.mock('./pocketRepo', () => ({ pocketRepoDir: 'pocket/', pocketOutDir: 'data/', requirePocketRepo: vi.fn() }));
vi.mock('@lewismoten/gamemaker-sandbox-engine/engine/render', () => ({ renderWorld: vi.fn(), VISIBLE_H: 0, VISIBLE_W: 0 }));
vi.mock('@lewismoten/gamemaker-sandbox-engine/gfx/screen', () => ({ Screen: class {} }));
vi.mock('@lewismoten/gamemaker-sandbox-tools/kit/gameSim', () => ({
  readDisk: vi.fn(),
  GameSim: class {
    ticks = 0;
    clock = 0;
    scene = 2;
    game = { scenes: Array.from({ length: 5 }, () => ({ gametype: 10 })) };
    w = {
      chr: { x: [0, 0], y: [0, 0], sequences: Array.from({ length: 5 }, () => ({ key: 0 })) },
      ci: { meter: Array<number>(30).fill(0) },
      scroll: {},
      sound: { play: () => false },
    };
    event() {}
    async tick() {
      this.ticks++;
      this.clock++;
      const scene = fixture.entries.get(this.clock);
      if (scene === undefined) return;
      this.scene = scene;
      // GameSim.enter resets the scene clock even if no recorded segment matches.
      this.ticks = 0;
      return 'link';
    }
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  process.argv = originalArgs;
  vi.resetModules();
  fixture.files.clear();
});

it('preserves pending key times through an unmatched entry and resets at the next segment', async () => {
  fixture.walk = {
    segments: [
      {
        scene: 2,
        keys: encodeKeys([
          { delta: 2, key: 77 },
          { delta: 3, key: 205 },
        ]),
      },
      { scene: 4, keys: encodeKeys([{ delta: 2, key: 57 }]) },
      { scene: 3, keys: encodeKeys([{ delta: 1, key: 185 }]) },
    ],
    rand: { seed: 1, per: 'scene' },
  } as Walkthrough;
  fixture.entries = new Map([
    [3, 3],
    [6, 4],
    [9, 3],
  ]);
  const player = new SegmentRecorder(fixture.walk);
  player.begin();
  player.enterScene(2);
  const expected: string[] = [];
  for (let tick = 1; tick <= 10; tick++) {
    for (const key of player.doPlayback()) expected.push(`K ${tick} ${key}`);
    const entered = fixture.entries.get(tick);
    if (entered !== undefined) player.enterScene(entered);
  }
  expect(expected).toEqual(['K 2 77', 'K 5 205', 'K 8 57', 'K 10 185']);
  process.argv = ['node', 'pocketHostCheck', 'fixture', '--ticks', '10', '--keep', '.tmp/pocket-host'];
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${String(code)}`);
  });
  await expect(import('./pocketHostCheck')).rejects.toThrow('exit 0');
  const keys = fixture.files
    .get('.tmp/pocket-host/fixture/keys.txt')!
    .split('\n')
    .filter((line) => line.startsWith('K '));
  expect(keys).toEqual(expected);
});
