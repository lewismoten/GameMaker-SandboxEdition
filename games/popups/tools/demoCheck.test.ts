// Replay coin pickups through the demo check: right pay, double pay, pay delayed to the number, a short tail.
import { expect, it, vi } from 'vitest';
import { COIN, POP100 } from '../src/monsters';

const state = vi.hoisted(() => ({ mode: 'good', wait: 70 }));

vi.mock('node:fs', async (load) => ({
  ...(await load<typeof import('node:fs')>()),
  readFileSync: () => new Uint8Array(),
}));
vi.mock('@lewismoten/gamemaker-sandbox-engine/formats/recording', () => ({
  parseRecording: () => [
    { delta: 1, key: 77 },
    { delta: state.wait, key: 1 },
    { delta: 0, key: 129 },
  ],
}));
vi.mock('./sim', () => ({
  GameSim: class {
    ci = { score: 20 };
    w = { mm: [COIN, COIN, COIN].map((monnum) => ({ monnum })) };
    pressed = false;
    age = -1; // ticks since the coin was taken
    press() {
      this.pressed = true;
    }
    tick() {
      if (this.pressed && this.age < 0) this.age = 0;
      else if (this.age >= 0) this.age++;
      if (this.age < 0) return;
      const popup = this.age < 5 ? [{ monnum: POP100 }] : [];
      this.w.mm = [{ monnum: COIN }, { monnum: COIN }, ...popup];
      if (state.mode === 'double' && this.age === 0) this.ci.score += 200;
      if (state.mode === 'good' && this.age === 0) this.ci.score += 100;
      if (state.mode === 'delayed' && this.age === 1) this.ci.score += 100;
    }
  },
}));

async function run(mode: string, wait = 70): Promise<'ok' | 'rejected'> {
  vi.resetModules();
  state.mode = mode;
  state.wait = wait;
  const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('demo rejected');
  });
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await import('./demoCheck');
    return 'ok';
  } catch {
    return 'rejected';
  } finally {
    exit.mockRestore();
    log.mockRestore();
  }
}

it('accepts a coin that pays 100 on the tick it is taken', async () => {
  expect(await run('good')).toBe('ok');
});
it('rejects a demo coin that pays 200', async () => {
  expect(await run('double')).toBe('rejected');
});
it('rejects a coin that pays nothing while the payment arrives a tick later', async () => {
  expect(await run('delayed')).toBe('rejected');
});
it('replays the recorded wait before Escape, so a shortened tail is rejected', async () => {
  expect(await run('good', 0)).toBe('rejected');
});
