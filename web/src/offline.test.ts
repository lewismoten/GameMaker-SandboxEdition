// Worker retries keep one update timer; a waiting update reloads only on request.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeDoc } from '../test/fakeDom';

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('keeps one hourly timer and sends resources once after three precache failures and Retry', async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv('PROD', true);
  vi.stubGlobal('window', { setInterval, clearInterval });
  vi.stubGlobal('location', { origin: 'https://example.test' });
  const resource = 'https://example.test/app.js';
  vi.stubGlobal('performance', {
    now: () => 0,
    getEntriesByType: () => [{ name: resource }, { name: resource }, { name: 'https://other.test/app.js' }],
  });
  const registrations = Array.from({ length: 4 }, () => {
    const worker = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() });
    const reg = Object.assign(new EventTarget(), {
      installing: null as typeof worker | null,
      active: null as typeof worker | null,
      waiting: null,
      update: vi.fn().mockResolvedValue(undefined),
    });
    reg.installing = worker;
    return { worker, reg };
  });
  let resolveReady!: (reg: (typeof registrations)[number]['reg']) => void;
  const ready = new Promise<(typeof registrations)[number]['reg']>((resolve) => {
    resolveReady = resolve;
  });
  const register = vi.fn();
  vi.stubGlobal('navigator', { serviceWorker: { controller: null, register, ready } });
  const { startOfflineWorker } = await import('./offline');
  const liveTimers: number[] = [];
  for (const [index, { reg, worker }] of registrations.entries()) {
    register.mockResolvedValueOnce(reg);
    startOfflineWorker();
    await vi.advanceTimersByTimeAsync(0);
    if (index < 3) {
      // Registration succeeded, but a shell precache 404 rejects installation.
      // The browser makes that worker redundant; its shared ready promise stays pending.
      worker.state = 'redundant';
      reg.installing = null;
      worker.dispatchEvent(new Event('statechange'));
    } else {
      reg.active = worker;
      reg.installing = null;
      worker.state = 'activating';
      resolveReady(reg);
      await vi.advanceTimersByTimeAsync(0);
      expect(worker.postMessage).not.toHaveBeenCalled();
      worker.state = 'activated';
      worker.dispatchEvent(new Event('statechange'));
    }
    await vi.advanceTimersByTimeAsync(0);
    liveTimers.push(vi.getTimerCount());
  }

  const recovered = registrations[3];
  expect.soft(liveTimers).toEqual([1, 1, 1, 1]);
  expect.soft(recovered.worker.postMessage).toHaveBeenCalledTimes(1);
  expect(recovered.worker.postMessage).toHaveBeenCalledWith({ cacheUrls: [resource] });

  // Retrying the same successful registration and repeated lifecycle notifications
  // must not resend the list or add another timer.
  register.mockResolvedValueOnce(recovered.reg);
  startOfflineWorker();
  await vi.advanceTimersByTimeAsync(0);
  recovered.reg.dispatchEvent(new Event('updatefound'));
  recovered.worker.dispatchEvent(new Event('statechange'));
  expect(vi.getTimerCount()).toBe(1);
  expect(recovered.worker.postMessage).toHaveBeenCalledTimes(1);
  // Superseded registrations no longer own lifecycle listeners, either.
  for (const { reg, worker } of registrations.slice(0, 3)) {
    reg.active = worker;
    worker.state = 'activated';
    worker.dispatchEvent(new Event('statechange'));
    expect(worker.postMessage).not.toHaveBeenCalled();
  }
  await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
  expect(registrations.map(({ reg }) => reg.update.mock.calls.length)).toEqual([0, 0, 0, 1]);
});

it('ignores an older registration attempt that resolves after Retry', async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv('PROD', true);
  vi.stubGlobal('window', { setInterval, clearInterval });
  const registration = () => Object.assign(new EventTarget(), { installing: null, active: null, waiting: null, update: vi.fn().mockResolvedValue(undefined) });
  const older = registration();
  const current = registration();
  let resolveOlder!: (reg: typeof older) => void;
  const pending = new Promise<typeof older>((resolve) => {
    resolveOlder = resolve;
  });
  const register = vi.fn().mockReturnValueOnce(pending).mockResolvedValueOnce(current);
  vi.stubGlobal('navigator', { serviceWorker: { controller: null, register } });
  const { startOfflineWorker } = await import('./offline');
  startOfflineWorker();
  startOfflineWorker();
  await vi.advanceTimersByTimeAsync(0);
  resolveOlder(older);
  await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
  expect(vi.getTimerCount()).toBe(1);
  expect(older.update).not.toHaveBeenCalled();
  expect(current.update).toHaveBeenCalledOnce();
});

async function offerWaitingUpdate() {
  vi.resetModules();
  const { registerServiceWorker } = await import('./offline');
  const worker = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() });
  const reg = Object.assign(new EventTarget(), { active: { postMessage: vi.fn() }, installing: worker, waiting: null as typeof worker | null });
  const sw = Object.assign(new EventTarget(), { controller: null as typeof worker | null, register: async () => reg, ready: Promise.resolve(reg) });
  const reload = vi.fn();
  const doc = new FakeDoc();
  const create = doc.createElement.bind(doc);
  doc.createElement = (tag) => Object.assign(create(tag), { style: {} });
  Object.assign(doc.body, { prepend: doc.body.append.bind(doc.body) });

  vi.stubGlobal('navigator', { serviceWorker: sw });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout: vi.fn(), clearTimeout: vi.fn(), setInterval: vi.fn() }));
  vi.stubGlobal('location', { pathname: '/', reload });
  vi.stubGlobal('document', doc);

  vi.stubEnv('PROD', true);
  registerServiceWorker();
  await Promise.resolve();
  reg.dispatchEvent(new Event('updatefound'));
  reg.waiting = worker;
  worker.state = 'installed';
  worker.dispatchEvent(new Event('statechange'));
  const button = doc.body.children[0]?.children.find((el) => el.textContent === 'Reload');
  expect(button).toBeDefined();
  const takeOver = () => {
    reg.waiting = null;
    reg.active = worker;
    sw.controller = worker;
    sw.dispatchEvent(new Event('controllerchange'));
  };
  return { clickReload: () => button!.fire('click'), takeOver, worker, reload, sw, doc };
}

it('reloads once when the requested update first takes control', async () => {
  const { clickReload, takeOver, worker, reload, sw } = await offerWaitingUpdate();
  clickReload();
  expect(worker.postMessage).toHaveBeenCalledWith({ type: 'skip-waiting' });
  expect(reload).not.toHaveBeenCalled();

  takeOver();
  expect(reload).toHaveBeenCalledOnce();
  sw.dispatchEvent(new Event('controllerchange'));
  expect(reload).toHaveBeenCalledOnce();
});

it('reloads on click when another tab has already activated the offered worker', async () => {
  const { clickReload, takeOver, worker, reload } = await offerWaitingUpdate();
  takeOver();
  expect(reload).not.toHaveBeenCalled();

  clickReload();
  expect(reload).toHaveBeenCalledOnce();
  expect(worker.postMessage).not.toHaveBeenCalledWith({ type: 'skip-waiting' });
});

it('reloads from the load-error notice when another tab already activated the update', async () => {
  const { takeOver, worker, reload, doc } = await offerWaitingUpdate();
  takeOver();
  window.dispatchEvent(new Event('vite:preloadError'));
  const notice = doc.body.children.find((el) => el.isConnected);
  expect(notice?.children[0].textContent).toContain('Reload to try again.');
  expect(reload).not.toHaveBeenCalled();
  notice?.children.find((el) => el.textContent === 'Reload')?.fire('click');
  expect(reload).toHaveBeenCalledOnce();
  expect(worker.postMessage).not.toHaveBeenCalledWith({ type: 'skip-waiting' });
});
