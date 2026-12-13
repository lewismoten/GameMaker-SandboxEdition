// Exercise DAST output collisions with all CLI writes intercepted.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
  renameSync: vi.fn(),
  rmdirSync: vi.fn(),
  unlinkSync: vi.fn(),
  rmSync: vi.fn(() => {
    throw new Error('unexpected removal');
  }),
  writeFileSync: vi.fn(),
}));
vi.mock('@lewismoten/gamemaker-sandbox-tools/kit/gameSim', () => ({
  readDisk: () => {
    throw new Error('unexpected disk read');
  },
}));

const games = dirname(dirname(fileURLToPath(import.meta.url)));
const argv = process.argv;
afterEach(() => {
  process.argv = argv;
  vi.clearAllMocks();
  vi.resetModules();
});

it.each([games, join(games, 'first-steps', 'new-output'), dirname(games)])('refuses an overlapping output root %s before writing', async (out) => {
  process.argv = ['node', 'dast.ts', '--out', out, 'first-steps'];
  await expect(import('./dast')).rejects.toThrow(/overlap/i);
  expect(mkdirSync).not.toHaveBeenCalled();
  expect(rmSync).not.toHaveBeenCalled();
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('preserves an existing index in an unmarked output root', async () => {
  const out = dirname(games);
  process.argv = ['node', 'dast.ts', '--out', join(out, 'web'), 'src'];
  await expect(import('./dast')).rejects.toThrow(/DAST output/i);
  expect(rmSync).not.toHaveBeenCalled();
  expect(writeFileSync).toHaveBeenCalledTimes(1);
  expect(writeFileSync).toHaveBeenCalledWith(expect.stringContaining('.dast-claim-'), `${process.pid}\n`, { flag: 'wx' });
});

it('preserves an unmarked game directory even inside an accepted output root', async () => {
  const { prepareGameOutput } = await import('./dastOutput');
  expect(() => prepareGameOutput(games, 'first-steps')).toThrow(/DAST output marker/);
  expect(rmSync).not.toHaveBeenCalled();
  expect(writeFileSync).not.toHaveBeenCalled();
});
