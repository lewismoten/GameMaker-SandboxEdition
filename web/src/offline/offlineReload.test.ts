// A stalled registration lookup must not activate a worker after cancellation or timeout.
import { afterEach, expect, it, vi } from 'vitest';
import { requestOfflineReload } from '../offline';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(['cancel', 'timeout'] as const)('ignores a registration that arrives after %s', async (reason) => {
  vi.useFakeTimers();
  const postMessage = vi.fn();
  const reload = vi.fn();
  let resolve!: (registration: unknown) => void;
  const lookup = new Promise((done) => (resolve = done));
  vi.stubGlobal('location', { href: 'https://example.com/site/play.html', reload });
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: () => lookup } });
  const controller = new AbortController();
  const result = requestOfflineReload(controller.signal);
  if (reason === 'cancel') controller.abort();
  else await vi.advanceTimersByTimeAsync(10000);
  expect(await result).toBe(false);
  resolve({ scope: 'https://example.com/site/', waiting: { scriptURL: 'https://example.com/site/sw.js', postMessage } });
  await vi.advanceTimersByTimeAsync(0);
  expect(postMessage).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
