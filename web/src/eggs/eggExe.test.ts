// Resetting the ledger in a closed profile must work without reading reward data.
import { afterEach, expect, it, vi } from 'vitest';
import type { Ui } from '../retro/text/textUi';
import { runEggExe } from './eggExe';

vi.mock('../project/storage', () => ({ loadSaveData: async () => ({}) }));
const rewardRequested = vi.hoisted(() => vi.fn());
vi.mock('./bonus', () => {
  rewardRequested();
  throw new Error('The closed ledger requested reward data.');
});

afterEach(() => vi.unstubAllGlobals());

it('clears current and legacy tap progress before the egg gate opens', async () => {
  const stored = new Map([
    ['gm-eggs', '{"teddy":"added"}'],
    ['gm-egg-taps', '4'],
    ['gm-egg-hatched', '1'],
  ]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, removeItem: (key: string) => stored.delete(key) });
  const screen = { gameMakerColors: vi.fn(), fill: vi.fn(), write: vi.fn(), window: vi.fn(), resetPalette: vi.fn(), clear: vi.fn() };
  const next = vi.fn().mockResolvedValueOnce({ key: 'X' }).mockResolvedValue({ key: 'Escape' });
  await runEggExe({ screen, keys: { next } } as unknown as Ui);
  expect(next).toHaveBeenCalledTimes(2);
  expect(stored.size).toBe(0);
  expect(rewardRequested).not.toHaveBeenCalled();
});
