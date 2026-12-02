// Sample a popup that can disappear before the final walk finishes, and walks that fail.
import { expect, it, vi } from 'vitest';
import { POP100, STUCKPOP } from '../src/monsters';

const state = vi.hoisted(() => ({ visible: false, showPopup: false, blocked: false }));
vi.mock('./play', () => ({
  play: () => {
    const bot = {
      px: { x: 580 },
      log: [] as string[],
      tick: vi.fn(),
      wait: vi.fn(),
      async walk(x: number) {
        if (state.blocked) return `walk to ${x} stopped at 29.00`; // the crossing is blocked: no movement
        bot.px.x = x * 20;
        if (x === 34) {
          state.visible = state.showPopup;
          await bot.tick();
          state.visible = false;
          await bot.tick();
        }
        return undefined;
      },
    };
    return { sim: { ci: { score: 0, hitpts: 1, meter: [0, 1] } }, bot };
  },
}));
vi.mock('./route', async (load) => ({
  ...(await load<typeof import('./route')>()),
  alive: (_bot: unknown, n: number) => Number(n === STUCKPOP || (n === POP100 && state.visible)),
}));

async function run(showPopup: boolean, blocked = false) {
  vi.resetModules();
  Object.assign(state, { showPopup, blocked, visible: false });
  return import('./touchCheck');
}

it.each([false, true])('checks whether a final number appeared during the walk (appeared: %s)', async (showPopup) => {
  if (showPopup) await expect(run(true)).resolves.toBeDefined();
  else await expect(run(false)).rejects.toThrow('the last number did not appear');
});

it('rejects a blocked crossing even if a number shows', async () => {
  await expect(run(true, true)).rejects.toThrow('stopped at');
});
