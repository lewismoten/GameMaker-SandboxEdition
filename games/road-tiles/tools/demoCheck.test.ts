// The title demo must win cleanly, consume all keys and enter exactly the expected scenes.
import { afterEach, expect, it, vi } from 'vitest';

const { replay } = vi.hoisted(() => ({ replay: vi.fn() }));
vi.mock('../../kit/walkthrough', () => ({ replay }));
vi.mock('node:fs', async (original) => ({ ...(await original<typeof import('node:fs')>()), readFileSync: () => new Uint8Array(0) }));

const success = { scenes: [2, 3, 4, 1], keysLeft: 0, won: true };

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

it.each([
  { ...success, won: false, error: 'failed' },
  { ...success, won: false },
  { ...success, error: 'failed after entering the ending' },
  { ...success, keysLeft: 1 },
  { ...success, scenes: [2, 3, 4, 1, 2] },
  { ...success, scenes: [2, 4, 3, 1] },
  { ...success, scenes: [2, 3, 4] },
])('rejects an unsuccessful or inexact replay: %j', async (result) => {
  replay.mockResolvedValue(result);
  const log = vi.spyOn(console, 'log');
  vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('checker exited');
  });
  await expect(import('./demoCheck')).rejects.toThrow('checker exited');
  expect(process.exit).toHaveBeenCalledWith(1);
  expect(log.mock.calls.flat().join('\n')).not.toContain('demoCheck ok');
});

it('accepts a clean win with every key played and the exact scene sequence', async () => {
  replay.mockResolvedValue(success);
  const log = vi.spyOn(console, 'log');
  const exit = vi.spyOn(process, 'exit');
  await import('./demoCheck');
  expect(exit).not.toHaveBeenCalled();
  expect(log.mock.calls.flat().join('\n')).toContain('demoCheck ok');
});
