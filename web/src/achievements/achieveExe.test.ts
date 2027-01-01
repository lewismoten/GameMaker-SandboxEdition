// ACHIEVE.EXE keeps selected descriptions whole within two 72-column rows above the status.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import type { Ui } from '../retro/text/textUi';
import * as catalog from './catalog';
import { runAchieveExe } from './achieveExe';
import { loadAchievements } from './store';

vi.mock('./store', () => ({ loadAchievements: vi.fn(), unlockAchievement: vi.fn() }));
afterEach(() => vi.restoreAllMocks());

async function visit(keys: string[], check: (rows: string[], step: number) => void) {
  const screen = {
    gameMakerColors: vi.fn(),
    fill: vi.fn(),
    window: vi.fn(),
    resetPalette: vi.fn(),
    clear: vi.fn(),
    write: vi.fn<(x: number, y: number, at: number, text: string) => void>(),
  };
  let step = 0;
  await runAchieveExe({
    screen,
    keys: {
      next: async () => {
        const writes = screen.write.mock.calls.slice().reverse();
        const rows = [18, 19, 20].map((y) => writes.find((call) => call[0] === 4 && call[1] === y)?.[3] ?? '');
        check(rows, step++);
        return { key: keys.shift() ?? 'Escape' };
      },
    },
  } as unknown as Ui);
  expect(screen.window).toHaveBeenCalledWith(2, 2, 76, 20, expect.any(Number), expect.any(Number));
}

describe('ACHIEVE.EXE descriptions', () => {
  it.each([71, 72, 73])('preserves a %i-character description at the row boundary', async (length) => {
    const desc = `${'word '.repeat(13)}${'x'.repeat(length - 65)}`;
    vi.spyOn(catalog, 'shownText').mockReturnValue({ title: 'Boundary', desc, icon: '' });
    vi.mocked(loadAchievements).mockResolvedValue({ unlocked: {}, progress: {}, sets: {} });
    await visit(['Escape'], ([first, second, state]) => {
      expect(first).toHaveLength(72);
      expect(second).toHaveLength(72);
      expect([first.trimEnd(), second.trimEnd()].filter(Boolean).join(' ')).toBe(desc);
      expect(Boolean(second.trim())).toBe(length > 72);
      expect(state).toContain('Not yet.');
    });
  });

  it.each([false, true])('shows every catalog description or hint in full (earned: %s)', async (earned) => {
    const unlocked = earned ? Object.fromEntries(catalog.ACHIEVEMENTS.map((a) => [a.id, 0])) : {};
    vi.mocked(loadAchievements).mockResolvedValue({ unlocked, progress: {}, sets: {} });
    const entries = catalog.CATEGORIES.flatMap((c) => catalog.ACHIEVEMENTS.filter((a) => a.category === c.id));
    const keys = catalog.CATEGORIES.flatMap((c) => {
      const count = catalog.ACHIEVEMENTS.filter((a) => a.category === c.id).length;
      return [...Array<string>(count - 1).fill('ArrowDown'), 'ArrowRight'];
    });
    keys[keys.length - 1] = 'Escape';
    await visit(keys, ([first, second, state], step) => {
      const a = entries[step];
      const desc = catalog.shownText(a, earned).desc;
      expect(first, a.id).toHaveLength(72);
      expect(second, a.id).toHaveLength(72);
      expect([first.trimEnd(), second.trimEnd()].filter(Boolean).join(' '), a.id).toBe(toCp437(desc));
      expect(state, a.id).toContain(
        earned ? 'Unlocked ' : a.hidden ? 'Hidden. Keep looking.' : catalog.progressOf(a, { unlocked, progress: {}, sets: {} }) ? 'so far' : 'Not yet.',
      );
    });
  });
});
