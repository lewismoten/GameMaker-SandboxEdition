// FLAGS backup failures must leave progress and the visible backup unchanged; replacing a
// session's backup needs an explicit switch. Exercise the real backup code with a failing store.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runFlags } from './flags';
import { flagsBakNodes, makeBak, parseBak, readBak, writeBak } from './flagsBackup';
import * as achievementStore from '../../achievements/store';

const store = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), keep: vi.fn() }));
vi.mock('./flagsBackupStore', async (original) => ({ ...(await original<typeof import('./flagsBackupStore')>()), backupStore: store }));

describe('FLAGS backup protection', () => {
  const lines: string[] = [];
  const host = { screen: { print: (line: string) => lines.push(line) } } as never;

  beforeEach(async () => {
    const local = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => void local.set(key, value),
      removeItem: (key: string) => void local.delete(key),
    });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    vi.spyOn(achievementStore, 'snapshotAchievements').mockResolvedValue({ unlocked: {}, progress: {}, sets: {} });
    let stored: string | undefined;
    store.load.mockReset().mockImplementation(async () => stored);
    store.save.mockReset().mockImplementation(async (text: string) => {
      stored = text;
    });
    store.keep.mockReset().mockImplementation(async (text: string, force: boolean) => {
      const previous = (await store.load()) as string | undefined;
      if (previous && !force) return { saved: false, text: previous };
      await store.save(text);
      return { saved: true, text };
    });
    lines.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ['SET', 'BILL', '1'],
    ['CLEAR', 'BILL'],
    ['RESET', 'BILL'],
    ['RESET', 'ALL'],
  ])('aborts %s %s when the automatic backup cannot be stored, including a retry', async (...args) => {
    localStorage.setItem('gm-hint-phone-bill', '120000');
    store.save.mockRejectedValue(new Error('Quota exceeded'));
    for (let attempt = 0; attempt < 2; attempt++) {
      lines.length = 0;
      await runFlags(host, args);
      expect(localStorage.getItem('gm-hint-phone-bill')).toBe('120000');
      expect(lines.join('')).toContain('Error writing FLAGS.BAK. Nothing was changed.');
      expect(lines.join('')).not.toMatch(/Kept FLAGS.BAK|Done\./);
      expect(await readBak()).toBeNull();
      expect(await flagsBakNodes()).toEqual([]);
    }
    expect(store.save).toHaveBeenCalledTimes(2);
  });

  it('reports an explicit backup write failure without claiming it was saved', async () => {
    store.save.mockRejectedValue(new Error('Could not serialize'));
    await runFlags(host, ['/BACKUP']);
    expect(lines.join('')).toContain('Error writing FLAGS.BAK. Nothing was changed.');
    expect(lines.join('')).not.toContain('Saved C:');
    expect(await readBak()).toBeNull();
  });

  it('keeps the first successful automatic backup throughout later changes', async () => {
    localStorage.setItem('gm-hint-phone-bill', '120000');
    await runFlags(host, ['SET', 'BILL', '1']);
    const previous = await readBak();
    expect(parseBak(previous)!.local['gm-hint-phone-bill']).toBe('120000');
    expect(localStorage.getItem('gm-hint-phone-bill')).toBe('60000');
    expect(lines.join('')).toContain('Kept FLAGS.BAK first');
    await runFlags(host, ['CLEAR', 'BILL']);
    expect(localStorage.getItem('gm-hint-phone-bill')).toBeNull();
    expect(await readBak()).toBe(previous);
    expect(store.save).toHaveBeenCalledTimes(1);
  });

  it('does not replace an unusable existing file while preparing a mutation', async () => {
    await writeBak('Keep this old file');
    store.save.mockClear();
    localStorage.setItem('gm-hint-phone-bill', '120000');
    await runFlags(host, ['CLEAR', 'BILL']);
    expect(localStorage.getItem('gm-hint-phone-bill')).toBe('120000');
    expect(await readBak()).toBe('Keep this old file');
    expect(store.save).not.toHaveBeenCalled();
    expect(lines.join('')).toContain('No usable FLAGS.BAK. Use FLAGS /BACKUP /FORCE to replace it.');
  });

  it.each([['/RESTORE'], ['CLEAR', 'BILL']])('refuses %s when the backup local field is an array', async (...args) => {
    const previous = `FLAGS.BAK 1\r\n${JSON.stringify({ at: 1, local: [], ach: {} })}\r\n`;
    await writeBak(previous);
    store.save.mockClear();
    const replace = vi.spyOn(achievementStore, 'replaceAchievements').mockResolvedValue();
    localStorage.setItem('gm-hint-phone-bill', '120000');

    await runFlags(host, args);

    expect.soft(lines.join('')).toContain('No usable FLAGS.BAK.');
    expect.soft(lines.join('')).not.toMatch(/Restored from FLAGS.BAK|Done\./);
    expect.soft(localStorage.getItem('gm-hint-phone-bill')).toBe('120000');
    expect.soft(replace).not.toHaveBeenCalled();
    expect(await readBak()).toBe(previous);
    expect(store.save).not.toHaveBeenCalled();
    expect(parseBak(previous)).toBeUndefined();
  });

  it.each(['valid', 'unrecognized'])('refuses to overwrite an existing %s file', async (kind) => {
    const previous = kind === 'valid' ? await makeBak(5) : 'Keep this old file';
    await writeBak(previous);
    store.save.mockClear();
    localStorage.setItem('gm-hint-phone-bill', '60000');
    await runFlags(host, ['/BACKUP']);
    expect(await readBak()).toBe(previous);
    expect(store.save).not.toHaveBeenCalled();
    expect(lines.join('')).toContain('FLAGS.BAK already exists. Use FLAGS /BACKUP /FORCE to replace it.');
    expect(lines.join('')).not.toContain('Saved C:');
  });

  it('replaces an existing backup only with /BACKUP /FORCE', async () => {
    await writeBak(await makeBak(5));
    localStorage.setItem('gm-hint-phone-bill', '60000');
    const expected = await makeBak(10);
    vi.spyOn(Date, 'now').mockReturnValue(10);
    store.save.mockClear();
    await runFlags(host, ['/BACKUP', '/FORCE']);
    expect(await readBak()).toBe(expected);
    expect(store.save).toHaveBeenCalledExactlyOnceWith(expected);
    expect(lines.join('')).toContain('Saved C:\\DOS\\FLAGS.BAK.');
  });

  it('keeps the previous backup visible when a forced replacement fails', async () => {
    const previous = await makeBak(5);
    await writeBak(previous);
    store.save.mockRejectedValue(new Error('Quota exceeded'));
    await runFlags(host, ['/BACKUP', '/FORCE']);
    expect(lines.join('')).toContain('Error writing FLAGS.BAK. Nothing was changed.');
    expect(lines.join('')).not.toContain('Saved C:');
    expect(await readBak()).toBe(previous);
  });
});
