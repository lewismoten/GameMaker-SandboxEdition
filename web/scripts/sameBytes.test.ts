import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, win32 } from 'node:path';
import { diffHashes, hashGames, normalizeKey, scopeBaseline } from './sameBytes';

describe('diffHashes', () => {
  it('is empty for the same bytes', () => {
    expect(diffHashes({ 'a/disk/x': '1' }, { 'a/disk/x': '1' })).toEqual([]);
  });
  it('names added, removed and changed files', () => {
    expect(diffHashes({ 'a/x': '1', 'a/y': '1', 'a/z': '1' }, { 'a/x': '2', 'a/y': '1', 'a/w': '1' })).toEqual([
      'changed  a/x',
      'removed  a/z',
      'added    a/w',
    ]);
  });
});

describe('hashGames selection', () => {
  const make = (): string => {
    const dir = mkdtempSync(join(tmpdir(), 'samebytes-'));
    mkdirSync(join(dir, 'voice', 'disk'), { recursive: true });
    writeFileSync(join(dir, 'voice', 'disk', 'A'), 'a');
    return dir;
  };
  it('rejects an unknown id alone and beside a valid one', () => {
    const dir = make();
    expect(() => hashGames(dir, ['no-such-fixture'])).toThrow(/Unknown game id: no-such-fixture/);
    expect(() => hashGames(dir, ['voice', 'tpyo'])).toThrow(/tpyo/);
    expect(Object.keys(hashGames(dir, ['voice']))).toEqual(['voice/disk/A']);
  });
  it('rejects a selected game with no disk folder', () => {
    const dir = make();
    mkdirSync(join(dir, 'bare'));
    expect(() => hashGames(dir, ['bare'])).toThrow(/No disk folder/);
  });
});

describe('scoped Windows baseline', () => {
  it('matches a backslash key to its game and the scanned file', () => {
    const key = win32.relative('C:/games', 'C:/games/voice/disk/A');
    expect(key).toContain('\\');
    const scope = scopeBaseline({ [key]: '1', 'other/disk/B': '2' }, ['voice']);
    expect(scope).toEqual({ 'voice/disk/A': '1' });
    expect(diffHashes(scope, { [normalizeKey(key)]: '1' })).toEqual([]);
  });
});
