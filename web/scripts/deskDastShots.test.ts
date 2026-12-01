// Exercise the capture command with a separate storage map for each browser profile.
import { basename } from 'node:path';
import { expect, it, vi } from 'vitest';
import { eggsOpenFor } from '../src/eggs/eggGate';
import { CLOCK_HEART } from '../src/tinHearts/deskHearts';
import { huntComplete, statusOf } from '../src/tinHearts/tinHearts';

const HEART_IDS = vi.hoisted(() => ['alpha', 'beta', 'gamma', 'desk-clock']);
const shots = vi.hoisted(() => new Map<string, Map<string, string>>());
vi.mock('./forceTheme', () => ({ forceTheme: vi.fn(), assertTheme: vi.fn() }));
vi.mock('./perfLib', () => ({
  arg: (key: string) => (key === 'out' ? '.' : undefined),
  launch: () => ({
    close: vi.fn(),
    newContext: () => {
      const storage = new Map<string, string>();
      function capture({ path }: { path: string }) {
        shots.set(basename(path), new Map(storage));
      }
      const el = { count: () => 1, boundingBox: () => ({ x: 0, y: 0, width: 20, height: 20 }), screenshot: capture };
      return {
        addInitScript: (run: (arg: unknown) => void, arg: unknown) => {
          vi.stubGlobal('localStorage', { setItem: storage.set.bind(storage) });
          try {
            run(arg);
          } finally {
            vi.unstubAllGlobals();
          }
        },
        newPage: () => ({
          route: vi.fn(),
          goto: vi.fn(),
          evaluate: () => HEART_IDS,
          close: vi.fn(),
          waitForTimeout: vi.fn(),
          waitForSelector: vi.fn(),
          screenshot: capture,
          locator: () => ({ first: () => el, ...el }),
        }),
        close: vi.fn(),
      };
    },
  }),
}));

const parse = (storage: Map<string, string>, key: string) => JSON.parse(storage.get(key) ?? '{}') as Record<string, string>;
const eggCount = (storage: Map<string, string>) => Object.keys(parse(storage, 'gm-eggs')).length;

/** Whether the profile behind a shot opens either secret gate (secretGames.ts). */
function gatesOpen(storage: Map<string, string>): boolean {
  const eggs = parse(storage, 'gm-eggs');
  const hearts = parse(storage, 'gm-tin-hearts');
  const clockTaken = storage.has('gm-clock-heart');
  const states = HEART_IDS.map((id) => ({
    id,
    ...statusOf(id === CLOCK_HEART && clockTaken, hearts[id] as 'added' | 'broken' | undefined),
  }));
  return eggsOpenFor(Object.values(eggs).map((v) => ({ found: v === 'added' }))) || huntComplete(states);
}

it('populates the eggs only for the isolated perch close-up and keeps both gates closed', async () => {
  await import('./deskDastShots');
  for (const size of ['wide', 'phone']) {
    expect(eggCount(shots.get(`room-dark-${size}.png`)!)).toBe(0);
    expect(eggCount(shots.get(`close-dark-${size}-gameshelf.png`)!)).toBe(0);
    expect(eggCount(shots.get(`close-dark-${size}-eggperch.png`)!)).toBeGreaterThan(0);
    expect(Object.keys(parse(shots.get(`room-dark-${size}.png`)!, 'gm-tin-hearts')).length).toBeGreaterThan(0);
  }
  for (const [name, storage] of shots) expect(gatesOpen(storage), name).toBe(false);
});
