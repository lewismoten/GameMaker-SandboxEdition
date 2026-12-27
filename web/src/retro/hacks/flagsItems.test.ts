// A refused BBS caller deletion must keep related state and allow a successful FLAGS retry.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runFlags } from './flags';
import { writeBak } from './flagsBackup';
import * as achievementStore from '../../achievements/store';
import { account, BBS_ACCOUNT_KEY, newAccount, restoreAccount, updateAccount } from '../bbs/ratio';

// Keep the automatic backup writable while the caller's localStorage deletion fails.
vi.mock('./flagsBackupStore', async (original) => {
  let stored: string | undefined;
  return {
    ...(await original<typeof import('./flagsBackupStore')>()),
    backupStore: {
      load: async () => stored,
      save: async (text: string) => {
        stored = text;
      },
      keep: async (text: string, force: boolean) => {
        if (stored && !force) return { saved: false, text: stored };
        stored = text;
        return { saved: true, text };
      },
    },
  };
});

beforeEach(async () => {
  const local = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => local.get(key) ?? null,
    setItem: (key: string, value: string) => void local.set(key, value),
    removeItem: (key: string) => void local.delete(key),
  });
  vi.stubGlobal('window', { dispatchEvent: () => true });
  restoreAccount(null);
  await writeBak(null);
  vi.spyOn(achievementStore, 'snapshotAchievements').mockResolvedValue({ unlocked: {}, progress: {}, sets: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
  restoreAccount(null);
  vi.unstubAllGlobals();
});

it('reports a refused RESET BBS without clearing state, then clears it on a successful retry', async () => {
  const live = updateAccount((a) => ({ ...a, calls: 12, ulFiles: 3 }));
  const signups = '["test-caller"]';
  const door = '{"wins":2}';
  localStorage.setItem('gm-bbs-signups', signups);
  localStorage.setItem('gm-bbs-door-tictactoe', door);
  const remove = localStorage.removeItem.bind(localStorage);
  const write = vi.spyOn(localStorage, 'removeItem').mockImplementation((key: string) => {
    if (key === BBS_ACCOUNT_KEY) throw new DOMException('Storage unavailable', 'SecurityError');
    remove(key);
  });
  const lines: string[] = [];
  const host = { screen: { print: (line: string) => lines.push(line) } } as never;

  await runFlags(host, ['RESET', 'BBS']);

  expect(account()).toEqual(live);
  expect(localStorage.getItem(BBS_ACCOUNT_KEY)).toBe(JSON.stringify(live));
  expect(localStorage.getItem('gm-bbs-signups')).toBe(signups);
  expect(localStorage.getItem('gm-bbs-door-tictactoe')).toBe(door);
  expect(lines.join('')).toContain('Could not reset the BBS caller file. Please try again.');
  expect(lines.join('')).not.toMatch(/Done\.|You are a new caller again/);

  write.mockRestore();
  lines.length = 0;
  await runFlags(host, ['RESET', 'BBS']);

  expect(account()).toEqual(newAccount());
  expect(localStorage.getItem(BBS_ACCOUNT_KEY)).toBeNull();
  expect(localStorage.getItem('gm-bbs-signups')).toBeNull();
  expect(localStorage.getItem('gm-bbs-door-tictactoe')).toBeNull();
  expect(lines.join('').replace(/\s+/g, ' ')).toContain('You are a new caller again: calls, file points, sign-ups and the door game cleared.');
  expect(lines.join('')).toContain('Done. Game saves were not touched.');
  expect(lines.join('')).not.toContain('Could not reset');
});
