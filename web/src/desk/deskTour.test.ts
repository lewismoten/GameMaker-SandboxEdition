// The guided BBS call must put back both the caller's live progress and its saved copy.
import { afterEach, expect, it, vi } from 'vitest';
import type { ActDetail } from '../tour/pageAct';

const cases = [
  { name: 'stored caller', storedCalls: 7, pending: false },
  { name: 'stored caller with pending changes', storedCalls: 4, pending: true },
  { name: 'visit-only caller', storedCalls: null, pending: true },
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(
  cases.flatMap((caller) =>
    [false, true].flatMap((demoSaved) => [false, true].flatMap((refused) => ['bbs-end', 'dispose'].map((end) => ({ ...caller, demoSaved, refused, end })))),
  ),
)('restores $name on $end (demo saved: $demoSaved, cleanup write refused: $refused)', async ({ storedCalls, pending, demoSaved, refused, end }) => {
  vi.resetModules();
  vi.useFakeTimers();
  const data = new Map<string, string>();
  let refuse = false;
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (refuse && key === 'gm-bbs-sandbox-user') throw new Error('Caller file is full');
      data.set(key, value);
    },
    removeItem: (key: string) => {
      if (refuse && key === 'gm-bbs-sandbox-user') throw new Error('Caller file is blocked');
      data.delete(key);
    },
  };
  const window = new EventTarget();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', { activeElement: null });
  vi.stubGlobal('dispatchEvent', (event: Event) => window.dispatchEvent(event));
  const api = await import('../retro/bbs/ratio');
  const { deskTour } = await import('./deskTour');
  if (storedCalls !== null) storage.setItem(api.BBS_ACCOUNT_KEY, JSON.stringify({ ...api.newAccount(), calls: storedCalls }));
  api.account();
  if (pending) {
    refuse = true;
    api.updateAccount((a) => ({ ...a, calls: 7, dlFiles: 2, dlBytes: 2048, counted: 1, ulFiles: 3, ulBytes: 4096, ulTries: 2 }));
  }
  const before = { live: { ...api.account() }, snapshot: api.accountSnapshot(), stored: storage.getItem(api.BBS_ACCOUNT_KEY) };
  const desk = { isConnected: true, dataset: {} };
  const computer = { busy: false, downloads: { list: () => [], remove: vi.fn() }, stopAnyProgram: vi.fn(async () => {}) };
  const command = vi.fn(async () => {
    computer.busy = true;
    api.updateAccount((a) => ({ ...api.recordDownload(a, 8192, false), calls: a.calls + 1 }));
  });
  const dispose = deskTour(desk as unknown as HTMLElement, { computer, command } as unknown as Parameters<typeof deskTour>[1]);
  const act = (detail: ActDetail) => window.dispatchEvent(new CustomEvent('gm-tour-act', { detail }));
  try {
    refuse = !demoSaved;
    const ready = vi.fn();
    act({ do: 'bbs-call', ready });
    await vi.advanceTimersByTimeAsync(0);
    expect(ready).toHaveBeenCalledWith('shown');
    expect(command).toHaveBeenCalledOnce();
    expect(api.account().calls).toBe(8);
    const duringStored = storage.getItem(api.BBS_ACCOUNT_KEY);
    refuse = refused;
    if (end === 'dispose') dispose();
    else act({ do: 'bbs-end' });
    await vi.advanceTimersByTimeAsync(200);
    const after = { live: { ...api.account() }, snapshot: api.accountSnapshot(), stored: storage.getItem(api.BBS_ACCOUNT_KEY) };
    refuse = false;
    const next = api.updateAccount((a) => ({ ...a, calls: a.calls + 1 }));
    expect.soft(after.live).toEqual(before.live);
    expect.soft(after.snapshot).toBe(before.snapshot);
    expect.soft(after.stored).toBe(refused && demoSaved ? duringStored : before.stored);
    expect.soft(next.calls).toBe(8);
    expect.soft(storage.getItem(api.BBS_ACCOUNT_KEY)).toBe(JSON.stringify({ ...before.live, calls: 8 }));
    expect(computer.stopAnyProgram).toHaveBeenCalledOnce();
  } finally {
    dispose();
    await vi.runAllTimersAsync();
  }
});
