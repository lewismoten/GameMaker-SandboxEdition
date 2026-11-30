// Check the game IDs reaching the DAST CLI's disk lookup.
import { existsSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  existsSync: vi.fn(() => false),
  mkdirSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

vi.mock('./dastOutput', async (original) => ({
  ...(await original<typeof import('./dastOutput')>()),
  withOutputLock: vi.fn(async (_out: string, _games: string, publish: () => Promise<void>) => publish()),
}));

const argv = process.argv;
afterEach(() => {
  process.argv = argv;
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.resetModules();
});

it.each([
  { args: ['first-steps'], ids: ['first-steps'] },
  { args: ['first-steps', 'room-to-room'], ids: ['first-steps', 'room-to-room'] },
  { args: ['first-steps', '--out', 'renders'], ids: ['first-steps'] },
  { args: ['--out', 'renders', 'first-steps', 'room-to-room'], ids: ['first-steps', 'room-to-room'] },
])('checks each positional game for $args', async ({ args, ids }) => {
  process.argv = ['node', 'dast.ts', ...args];
  vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('unexpected usage exit');
  });
  await import('./dast');
  const disks = vi
    .mocked(existsSync)
    .mock.calls.map(([path]) => String(path))
    .filter((path) => basename(path) === 'disk');
  expect(disks.map((path) => basename(dirname(path)))).toEqual(ids);
});
