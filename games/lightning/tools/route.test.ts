// Check the observed storm timing against broken block timers on the built disk.
import { existsSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { bgBlock } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import { StarterBot } from '../../kit/starter/bot';
import { buildLevels } from '../src/levels';
import { DARK, LIT } from '../src/storm';
import { GameSim } from './sim';
import { flashAndRumble } from './route';

it.skipIf(!existsSync(new URL('../disk/one.bbl', import.meta.url)))('rejects a flash that stays lit on the first excess tick', async () => {
  const bot = new StarterBot(new GameSim());
  const { book, timed } = buildLevels().levels[0];
  for (const block of timed.filter((t) => t.name.endsWith('.lit'))) {
    const index = book.n(block.name);
    bgBlock(bot.sim.w, index).nextBl = index;
  }
  const tick = bot.tick.bind(bot);
  let ticks = 0;
  vi.spyOn(bot, 'tick').mockImplementation(() => {
    if (++ticks > DARK * 2) throw new Error('test stopped a stuck route');
    return tick();
  });
  await expect(flashAndRumble(bot)).rejects.toThrow(`the flash lasted ${LIT + 1} ticks`);
});

it.skipIf(!existsSync(new URL('../disk/one.bbl', import.meta.url))).each([DARK - 1, DARK + 1])(
  'rejects a complete dark interval of %i ticks at the first sign',
  async (duration) => {
    const bot = new StarterBot(new GameSim());
    const { book, timed } = buildLevels().levels[0];
    for (const block of timed.filter((t) => !t.name.endsWith('.lit'))) {
      bgBlock(bot.sim.w, book.n(block.name)).ntime = duration;
    }
    await expect(flashAndRumble(bot)).rejects.toThrow(`the sky: dark interval lasted ${duration} ticks`);
  },
);
