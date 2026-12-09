// FLAGS backup failures must leave progress and the visible backup unchanged; replacing a
// session's backup needs an explicit switch. Exercise the real backup code with a failing store.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runFlags } from './flags';
import { flagsBakNodes, makeBak, parseBak, readBak, writeBak } from './flagsBackup';
import { BACKUP_KEYS } from './flagsBackupKeys';
import { ITEMS } from './flagsItems';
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

  it('restores the original flags after a failed automatic backup and a refused second /BACKUP', async () => {
    const billKey = 'gm-hint-phone-bill';
    localStorage.setItem(billKey, '120000');
    vi.spyOn(achievementStore, 'replaceAchievements').mockResolvedValue();
    store.save.mockRejectedValueOnce(new Error('Quota exceeded'));

    await runFlags(host, ['SET', 'BILL', '1']);
    expect(lines.join('')).toContain('Error writing FLAGS.BAK. Nothing was changed.');
    expect(localStorage.getItem(billKey)).toBe('120000');
    expect(await readBak()).toBeNull();

    await runFlags(host, ['/BACKUP']);
    const original = await readBak();
    expect(parseBak(original)?.local[billKey]).toBe('120000');
    await runFlags(host, ['SET', 'BILL', '1']);
    expect(localStorage.getItem(billKey)).toBe('60000');

    lines.length = 0;
    await runFlags(host, ['/BACKUP']);
    expect(lines.join('')).toContain('FLAGS.BAK already exists. Use FLAGS /BACKUP /FORCE to replace it.');
    expect(await readBak()).toBe(original);
    expect(localStorage.getItem(billKey)).toBe('60000');

    await runFlags(host, ['/RESTORE']);
    expect(lines.join('')).toContain('Restored from FLAGS.BAK');
    expect(localStorage.getItem(billKey)).toBe('120000');
  });

  it.each(['setItem', 'removeItem'] as const)('reports a partial restore after a mid-restore %s failure and allows retry', async (method) => {
    vi.spyOn(achievementStore, 'replaceAchievements').mockResolvedValue();
    const keys = ['gm-reg-mail', 'gm-reg-reply', 'gm-hint-phone-bill'];
    const values = ['mail', 'reply', '120000'];
    if (method === 'setItem') keys.forEach((key, i) => localStorage.setItem(key, values[i]));
    const previous = await makeBak(5);
    await writeBak(previous);
    keys.forEach((key) => localStorage.removeItem(key));
    if (method === 'removeItem') keys.forEach((key, i) => localStorage.setItem(key, values[i]));
    const original = localStorage[method].bind(localStorage);
    const failureAt = method === 'setItem' ? 2 : BACKUP_KEYS.indexOf('gm-reg-reply') + 1;
    let calls = 0;
    const write = vi.spyOn(localStorage, method).mockImplementation((key: string, value?: string) => {
      if (++calls === failureAt) throw new DOMException('Storage is full', 'QuotaExceededError');
      original(key, value!);
    });

    await runFlags(host, ['/RESTORE']);

    expect(keys.map((key) => localStorage.getItem(key))).toEqual(method === 'setItem' ? ['mail', null, '120000'] : [null, 'reply', null]);
    expect(lines.join('')).not.toContain('Restored from FLAGS.BAK');
    expect(lines.join('')).toContain('Restore incomplete. Some data could not be saved.');
    expect(lines.join('')).toContain('FLAGS.BAK was kept. Free some space and try FLAGS /RESTORE again.');
    expect(await readBak()).toBe(previous);

    write.mockRestore();
    lines.length = 0;
    await runFlags(host, ['/RESTORE']);
    expect(keys.map((key) => localStorage.getItem(key))).toEqual(method === 'setItem' ? values : [null, null, null]);
    expect(lines.join('')).toContain('Restored from FLAGS.BAK');
    expect(lines.join('')).not.toContain('Restore incomplete');
    expect(await readBak()).toBe(previous);
  });

  it.each([
    ['gm-bbs-sandbox-user', '{"calls":7}', 1],
    ['gm-desk-clock', '3600000', 2],
    ['gm-courier', '{"got":["test-letter"]}', 1],
  ] as const)('reports a failed delegated restore write for %s', async (key, value, failureAt) => {
    vi.spyOn(achievementStore, 'replaceAchievements').mockResolvedValue();
    vi.spyOn(Date, 'now').mockReturnValue(10);
    localStorage.setItem(key, value);
    const previous = await makeBak(5);
    await writeBak(previous);
    localStorage.removeItem(key);
    const original = localStorage.setItem.bind(localStorage);
    let calls = 0;
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation((name: string, next: string) => {
      if (name === key && ++calls === failureAt) throw new DOMException('Storage is full', 'QuotaExceededError');
      original(name, next);
    });
    await runFlags(host, ['/RESTORE']);
    expect(lines.join('')).not.toContain('Restored from FLAGS.BAK');
    expect(lines.join('')).toContain('Restore incomplete. Some data could not be saved.');
    expect(await readBak()).toBe(previous);
    write.mockRestore();
    lines.length = 0;
    await runFlags(host, ['/RESTORE']);
    expect(lines.join('')).toContain('Restored from FLAGS.BAK');
    expect(localStorage.getItem(key)).toBe(value);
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

  it.each([
    { state: 'missing', text: undefined },
    { state: 'deleted', text: '' },
    { state: 'unparseable', text: 'Keep this old file' },
  ])('gives $state file recovery instructions in listing and restore', async ({ text }) => {
    store.load.mockResolvedValue(text);
    for (const item of ITEMS) vi.spyOn(item, 'show').mockResolvedValue(undefined);
    const replace = vi.spyOn(achievementStore, 'replaceAchievements').mockResolvedValue();
    localStorage.setItem('gm-hint-phone-bill', '120000');
    for (const args of [[], ['/RESTORE']]) {
      lines.length = 0;
      await runFlags(host, args);
      const output = lines.join('');
      if (text) {
        expect.soft(output).toContain('FLAGS.BAK exists but is unreadable. FLAGS /BACKUP /FORCE replaces it.');
        expect.soft(output).not.toMatch(/No FLAGS\.BAK yet|Make one with FLAGS \/BACKUP\./);
      } else {
        expect.soft(output).toContain(args.length ? 'No usable FLAGS.BAK. Make one with FLAGS /BACKUP.' : 'No FLAGS.BAK yet. FLAGS /BACKUP makes one.');
        expect.soft(output).not.toContain('/FORCE');
      }
    }
    expect(await readBak()).toBe(text || null);
    expect(localStorage.getItem('gm-hint-phone-bill')).toBe('120000');
    expect(store.save).not.toHaveBeenCalled();
    expect(store.keep).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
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

    expect.soft(lines.join('')).toContain(args[0] === '/RESTORE' ? 'FLAGS.BAK exists but is unreadable.' : 'No usable FLAGS.BAK.');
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
