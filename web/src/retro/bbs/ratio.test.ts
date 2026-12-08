// Caller records across FLAGS restores, refused writes, and guided tour checkpoints.
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

async function fixture() {
  vi.resetModules();
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
  vi.stubGlobal('localStorage', storage);
  return { api: await import('./ratio'), storage };
}

it('keeps the live caller and visit-only changes when a FLAGS restore write is refused', async () => {
  const { api, storage } = await fixture();
  const refuse = vi.spyOn(storage, 'setItem').mockImplementation(() => {
    throw new Error('Caller file is full');
  });
  const before = api.updateAccount((a) => ({ ...a, calls: 7 }));
  expect(api.restoreAccount(JSON.stringify({ ...api.newAccount(), calls: 3 }))).toBe(false);
  expect(api.account()).toEqual(before);
  expect(api.accountSnapshot()).toBe(JSON.stringify(before));
  refuse.mockRestore();
  expect(api.restoreAccount(JSON.stringify({ ...api.newAccount(), calls: 3 }))).toBe(true);
  expect(api.account().calls).toBe(3);
});

it('keeps a visit-only caller for the next call after another tab replaces the stored caller', async () => {
  const { api, storage } = await fixture();
  api.updateAccount((a) => ({ ...a, calls: 12 }));
  vi.spyOn(storage, 'setItem').mockImplementationOnce(() => {
    throw new Error('Caller file is full');
  });
  const pending = api.updateAccount((a) => api.recordUpload(a, 2048));
  storage.setItem(api.BBS_ACCOUNT_KEY, JSON.stringify({ ...api.newAccount(), calls: 7 }));

  const next = api.updateAccount((a) => ({ ...a, calls: a.calls + 1 }));
  expect(next).toEqual({ ...pending, calls: 13 });
  expect(storage.getItem(api.BBS_ACCOUNT_KEY)).toBe(JSON.stringify(next));
});

it.each([null, 7])('restores a cold caller checkpoint after a saved demo (stored calls: %s)', async (calls) => {
  const { api, storage } = await fixture();
  const raw = calls === null ? null : JSON.stringify({ ...api.newAccount(), calls });
  if (raw) storage.setItem(api.BBS_ACCOUNT_KEY, raw);
  const restore = api.accountCheckpoint();
  api.updateAccount((a) => ({ ...a, calls: 8 }));
  restore();
  expect(api.accountSnapshot()).toBe(raw);
  expect(api.account().calls).toBe(calls ?? 0);
  // The tour restores twice; changes made while stopping the demo cannot mutate its checkpoint.
  api.account().calls = 99;
  restore();
  expect(api.account().calls).toBe(calls ?? 0);
});

it.each([null, 7])('keeps a cold caller checkpoint live when a saved demo cannot be rolled back (stored calls: %s)', async (calls) => {
  const { api, storage } = await fixture();
  if (calls !== null) storage.setItem(api.BBS_ACCOUNT_KEY, JSON.stringify({ ...api.newAccount(), calls }));
  const restore = api.accountCheckpoint();
  api.updateAccount((a) => ({ ...a, calls: 8 }));
  const refuse = () => {
    throw new Error('Caller file is blocked');
  };
  vi.spyOn(storage, 'setItem').mockImplementation(refuse);
  vi.spyOn(storage, 'removeItem').mockImplementation(refuse);
  restore();
  expect(api.account().calls).toBe(calls ?? 0);
  expect(JSON.parse(api.accountSnapshot()!) as unknown).toEqual(api.account());
  expect(JSON.parse(storage.getItem(api.BBS_ACCOUNT_KEY)!) as unknown).toEqual({ ...api.newAccount(), calls: 8 });
});
