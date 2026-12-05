// Escape can leave a status check without waiting for worker installation.
import { afterEach, expect, it, vi } from 'vitest';
import { TextKeys, key } from '../retro/text/textInput';
import type { Ui } from '../retro/text/textUi';
import { offlineStatus, type OfflineStatus } from './offlineCopy';
import { runOfflineExe } from './offlineExe';

vi.mock('../offline', () => ({ startOfflineWorker: vi.fn() }));
vi.mock('./offlineCopy', () => ({ offlineStatus: vi.fn(), hasRoom: () => true, sizeText: () => '1 KB' }));
afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
});

it.each(['initial', 'retry'] as const)('exits during the %s worker check and ignores its late result', async (phase) => {
  vi.useFakeTimers();
  const keys = new TextKeys();
  const screen = { cursorVisible: true, gameMakerColors: vi.fn(), fill: vi.fn(), write: vi.fn(), window: vi.fn(), resetPalette: vi.fn(), clear: vi.fn() };
  const status = { supported: true, tiers: ['core'], workerProblem: 'Try again', storedMissing: 0 } as OfflineStatus;
  let finish!: (status: OfflineStatus) => void;
  if (phase === 'retry') vi.mocked(offlineStatus).mockResolvedValueOnce(status);
  vi.mocked(offlineStatus).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  let exited = false;
  const run = runOfflineExe({ screen, keys } as unknown as Ui).then(() => (exited = true));
  await vi.advanceTimersByTimeAsync(0);
  if (phase === 'retry') {
    keys.push(key('t'));
    await vi.advanceTimersByTimeAsync(0);
  }
  expect(finish).toBeTypeOf('function');
  keys.push(key('Escape'));
  await vi.advanceTimersByTimeAsync(100);
  expect(exited).toBe(true);
  await run;
  expect(screen.resetPalette).toHaveBeenCalledOnce();
  const writes = screen.write.mock.calls.length;
  finish(status);
  await vi.advanceTimersByTimeAsync(0);
  expect(screen.write).toHaveBeenCalledTimes(writes);
  expect(vi.getTimerCount()).toBe(0);
  keys.push(key('x'));
  expect(keys.poll()?.key).toBe('x');
});
