// An unanswered persistence request must not hold cancellation or change saved choices.
import { afterEach, expect, it, vi } from 'vitest';
import { makeOffline, type OfflineStatus } from './offlineCopy';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const status = { manifest: { files: [] }, version: 'one', files: [], tiers: ['core'], storedMissing: 0 } as unknown as OfflineStatus;

it.each(['pending', 'enqueued', 'already stopped'] as const)('leaves copy markers untouched when persistence is %s', async (timing) => {
  let finish!: (value: boolean) => void;
  let fail!: (error: Error) => void;
  const persist = vi.fn(
    () =>
      new Promise<boolean>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      }),
  );
  const request = vi.fn();
  const setItem = vi.fn();
  vi.stubGlobal('navigator', { storage: { persist }, locks: { request } });
  vi.stubGlobal('localStorage', { setItem });
  const stop = new AbortController();
  const add = vi.spyOn(stop.signal, 'addEventListener');
  const remove = vi.spyOn(stop.signal, 'removeEventListener');
  if (timing === 'already stopped') stop.abort();
  const result = makeOffline(status, () => {}, stop.signal);
  if (timing === 'enqueued') finish(false);
  stop.abort();
  let outcome: unknown = 'pending';
  void result.then((value) => (outcome = value));
  // Flush promise continuations without delivering the outstanding permission result.
  for (let turn = 0; turn < 20; ++turn) await Promise.resolve();
  expect(outcome).toMatchObject({ ok: false, reason: 'canceled' });
  expect(setItem).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  if (timing === 'already stopped') {
    expect(persist).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  } else {
    expect(add).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledExactlyOnceWith('abort', add.mock.calls[0][1]);
    fail(new Error('Late permission failure'));
    await Promise.resolve();
    expect(setItem).not.toHaveBeenCalled();
  }
});

it.each(['resolved', 'rejected'] as const)('cleans up the persistence abort subscription when permission is %s', async (outcome) => {
  const persist = outcome === 'resolved' ? vi.fn().mockResolvedValue(false) : vi.fn().mockRejectedValue(new Error('Permission denied'));
  const request = vi.fn().mockRejectedValue(new Error('Installation unavailable'));
  vi.stubGlobal('navigator', { storage: { persist }, locks: { request } });
  vi.stubGlobal('location', { href: 'https://example.test/' });
  vi.stubGlobal('localStorage', { setItem: vi.fn() });
  const stop = new AbortController();
  const add = vi.spyOn(stop.signal, 'addEventListener');
  const remove = vi.spyOn(stop.signal, 'removeEventListener');
  expect(await makeOffline(status, () => {}, stop.signal)).toMatchObject({ ok: false, reason: 'network' });
  expect(request).toHaveBeenCalledOnce();
  expect(add).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledExactlyOnceWith('abort', add.mock.calls[0][1]);
});
