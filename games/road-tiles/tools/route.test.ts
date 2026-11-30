// Missing road tiles must be caught between the bot's stopping points in every direction.
import { afterEach, expect, it, vi } from 'vitest';
import type { StarterBot } from '../../kit/starter/bot';
import { SEQ } from '../../kit/starter/ids';

const { at } = vi.hoisted(() => ({ at: vi.fn<(x: number, y: number) => string>(() => 'road.h') }));
vi.mock('../src/levels', () => ({
  buildLevels: () => ({ levels: [{ map: { at } }, { start: [1, 10] }, { map: { at } }] }),
}));
import { corners, ground } from './route';

afterEach(() => at.mockReset());

function botAt(x: number, y: number): StarterBot {
  const px = { x: x * 20, y: y * 20 };
  return {
    px,
    log: [],
    sim: { w: { chr: { cseq: SEQ.idle } } },
    say: () => {},
    wait: async () => undefined,
    walk: async (column: number) => {
      px.x = column * 20;
      return undefined;
    },
    climb: async (_dir: string, row: number) => {
      px.y = row * 20;
      if (row === 13) {
        px.x = 20;
        px.y = 200;
        return 'link';
      }
      return undefined;
    },
  } as unknown as StarterBot;
}

it.each([
  [4, 2], // right, before the first corner
  [8, 3], // down, between two corners
  [12, 9], // left, on the return straight
])('rejects grass at intermediate cell %i,%i', async (x, y) => {
  at.mockImplementation((column: number, row: number) => (column === x && row === y ? 'grass' : 'road.h'));
  await expect(corners(botAt(1, 2))).rejects.toThrow(`block ${x},${y} is grass`);
});

it('rejects a missing tile while traveling up the crossroads', async () => {
  at.mockImplementation((x: number, y: number) => (x === 3 && y === 4 ? 'grass' : 'road.h'));
  await expect(ground(botAt(1, 6))).rejects.toThrow('block 3,4 is grass');
});

it('accepts continuous straights without adding movement stops', async () => {
  at.mockReturnValue('road.h');
  const bot = botAt(1, 2);
  const walk = vi.spyOn(bot, 'walk');
  const climb = vi.spyOn(bot, 'climb');
  await corners(bot);
  expect(walk.mock.calls.map(([x]) => x)).toEqual([8, 14, 9]);
  expect(climb.mock.calls.map(([, y]) => y)).toEqual([5, 9, 13]);
});
