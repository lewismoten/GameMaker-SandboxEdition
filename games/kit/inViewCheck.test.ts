// Replay small camera fixtures through the row collector and CLI without building a game disk.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';

const { frames } = vi.hoisted(() => ({ frames: [] as { w: World; scene: number }[] }));
vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  existsSync: () => true,
  readFileSync: () => '{}',
}));
vi.mock('./walkthrough', () => ({
  replay: async (_id: string, _walk: unknown, opts: { onWorld: (w: World, scene: number, frame: number) => void }) => {
    frames.forEach(({ w, scene }, i) => opts.onWorld(w, scene, i));
  },
}));

const world = { mx: 99, my: 99, scroll: { nx: 0, ny: 0, littleShiftx: 0, littleShifty: 0 } } as unknown as World;
const argv = process.argv;
beforeEach(() => {
  vi.resetModules();
  frames.length = 0;
});
afterEach(() => {
  process.argv = argv;
  vi.restoreAllMocks();
});

it.each([
  { scroll: world.scroll, rows: '0-8, 99', cols: '0-14, 99' },
  { scroll: { ...world.scroll, nx: 8, ny: 4 }, rows: '0-8, 99', cols: '0-14, 99' },
  { scroll: { ...world.scroll, nx: 8, ny: 4, littleShiftx: 1, littleShifty: 1 }, rows: '0-9, 99', cols: '0-15, 99' },
])('prints separate canonical runs at camera (99, 99) with scroll $scroll', async ({ scroll, rows, cols }) => {
  frames.push({ w: { ...world, scroll }, scene: 12 });
  process.argv = ['node', 'inViewCheck.ts', 'fixture', '--rows'];
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  await import('./inViewCheck');
  expect(log.mock.calls).toEqual([[`fixture scene 12: rows ${rows}, columns ${cols}`]]);
});

it('unions actual cells across frames, preserving gaps and keeping scenes separate', async () => {
  frames.push({ w: world, scene: 12 }, { w: { ...world, mx: 30, my: 30 }, scene: 12 }, { w: world, scene: 12 }, { w: { ...world, mx: 0, my: 0 }, scene: 13 });
  const { rowsOfGame } = await import('./inView');
  expect(await rowsOfGame('fixture')).toEqual(
    new Map([
      [
        12,
        {
          rows: [...Array.from({ length: 9 }, (_, i) => i), ...Array.from({ length: 10 }, (_, i) => i + 30), 99],
          cols: [...Array.from({ length: 15 }, (_, i) => i), ...Array.from({ length: 16 }, (_, i) => i + 30), 99],
        },
      ],
      [13, { rows: Array.from({ length: 10 }, (_, i) => i), cols: Array.from({ length: 16 }, (_, i) => i) }],
    ]),
  );
});
