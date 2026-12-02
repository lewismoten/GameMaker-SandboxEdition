// Level 3's route must fail when something cuts the goodbye (BYE) before its end tick, even if the
// walk to the door then reports no clip left: a double of the bot, its clip cleared mid-walk.
import { expect, it } from 'vitest';
import type { StarterBot } from '../../kit/starter/bot';
import { ORIGIN } from '../../kit/starter/map';
import { GROUND, L3, buildLevels } from '../src/levels';
import { WAVES } from '../src/waves';
import { letItFinish } from './route';

const HUSH = [...buildLevels().book.index].findIndex(([n]) => n === 'hush');

/** A bot that walks one column a tick, has all 90 points at column 41, and plays BYE for `byeTicks` once it reaches the speaker; walking into column `cutAt` clears it early. */
function double(byeTicks: number, cutAt?: number) {
  const map = new Array<number>(100 * 100).fill(HUSH);
  let clock = 0;
  let col = 3;
  let clip: { name: string; until: number } | undefined;
  const left = () => (clip ? Math.max(0, clip.until - clock) : 0);
  const sim = {
    ci: { score: 0 },
    get clip() {
      return clip;
    },
    set clip(c) {
      clip = c;
    },
    w: {
      map,
      get mm() {
        return left() > 0 ? [{ monnum: WAVES }] : [];
      },
    },
    get clipTicksLeft() {
      return left();
    },
    snapshot: () => ({ clock, col, clip: clip && { ...clip } }),
    restore: (s: { clock: number; col: number; clip: typeof clip }) => ((clock = s.clock), (col = s.col), (clip = s.clip)),
  };
  const step = () => clock++;
  const bot = {
    sim,
    log: [] as string[],
    say: (s: string) => bot.log.push(s),
    snapshot: () => ({ sim: sim.snapshot() }),
    restore: (s: { sim: ReturnType<typeof sim.snapshot> }) => sim.restore(s.sim),
    tick: async () => (step(), undefined),
    async walk(bx: number, _label = '', _max = 900, opts: { afterWalkTick?: () => void } = {}) {
      while (col < bx) {
        step();
        col++;
        if (col === cutAt) sim.clip = undefined;
        if (col === 41) sim.ci.score = 90;
        if (col === L3.speaker + 1) sim.clip = { name: 'BYE', until: clock + byeTicks };
        opts.afterWalkTick?.();
      }
      if (bx >= 49) return 'end' as const;
      return undefined;
    },
  };
  expect(map[(ORIGIN + GROUND - 1) * 100 + ORIGIN + L3.speaker]).toBe(HUSH);
  return bot as unknown as StarterBot;
}

it('passes when the goodbye plays to its end before the door', async () => {
  await expect(letItFinish(double(5))).resolves.toBeUndefined();
});

it('fails when the goodbye is cut before its end tick', async () => {
  await expect(letItFinish(double(50, 40))).rejects.toThrow(/cut|replaced/);
});
