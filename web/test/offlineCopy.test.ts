// The offline copy: sizes in words, and checking there is room.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameCount, hasRoom, sizeText } from '../src/offline/offlineCopy';

import { offlineWorkerStatus, registerSiteWorker } from '../src/offline/workerStatus';

describe('offline worker', () => {
  const base = 'https://example.test/site/';
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    ['https://example.test/', 'https://example.test/sw.js'],
    [base, base + 'other-worker.js'],
  ])('rejects an active worker for scope %s and script %s', async (scope, scriptURL) => {
    vi.stubGlobal('location', { href: base });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ scope, active: { state: 'activated', scriptURL } }) } });
    expect((await offlineWorkerStatus()).workerProblem).toContain('Retry');
  });

  it('remembers a policy-blocked registration after its rejection settles and clears it on retry', async () => {
    vi.stubGlobal('location', { href: base });
    const register = vi.fn().mockRejectedValueOnce(new DOMException('The provided scriptURL violates the Content Security Policy.', 'SecurityError'));
    vi.stubGlobal('navigator', { serviceWorker: { register, getRegistration: async () => undefined } });
    await expect(registerSiteWorker()).rejects.toThrow('Content Security Policy');
    const blocked = await offlineWorkerStatus();
    expect(blocked.workerProblem).toMatch(/blocked.*(browser|site)/i);
    expect(blocked.workerProblem).not.toContain('Retry');
    expect(blocked).toHaveProperty('workerBlocked', true);
    register.mockRejectedValueOnce(new TypeError('Network error'));
    await expect(registerSiteWorker()).rejects.toThrow('Network error');
    expect((await offlineWorkerStatus()).workerProblem).toContain('Retry while connected');
    expect(await offlineWorkerStatus()).not.toHaveProperty('workerBlocked', true);
  });

  it('returns a retry state if installation stays pending', async () => {
    vi.useFakeTimers();
    const installing = Object.assign(new EventTarget(), { state: 'installing', scriptURL: base + 'sw.js' });
    vi.stubGlobal('location', { href: base });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ scope: base, installing }) } });
    const problem = offlineWorkerStatus();
    await vi.advanceTimersByTimeAsync(10000);
    expect((await problem).workerProblem).toContain('still starting');
  });

  it('lets a first install pass through installed and activate without asking for Reload', async () => {
    vi.useFakeTimers();
    const worker = Object.assign(new EventTarget(), { state: 'installing', scriptURL: base + 'sw.js' });
    const reg = {
      scope: base,
      installing: worker as typeof worker | null,
      waiting: null as typeof worker | null,
      active: null as typeof worker | null,
    };
    vi.stubGlobal('location', { href: base });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => reg } });
    const status = offlineWorkerStatus();
    let settled = false;
    void status.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    reg.installing = null;
    reg.waiting = worker;
    worker.state = 'installed';
    worker.dispatchEvent(new Event('statechange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    // With no older active worker, siteWorker.ts calls skipWaiting during install.
    reg.waiting = null;
    reg.active = worker;
    worker.state = 'activated';
    worker.dispatchEvent(new Event('statechange'));
    expect(await status).toEqual({ workerProblem: undefined, waitingWorker: undefined });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('offline copy', () => {
  it('says sizes the way people read them', () => {
    expect(sizeText(300)).toBe('1 KB');
    expect(sizeText(512 * 1024)).toBe('512 KB');
    expect(sizeText(31.25 * 1024 * 1024)).toBe('31.3 MB');
    expect(sizeText(10 * 1024 ** 3)).toBe('10.0 GB');
  });

  it('checks there is room, with a little to spare, when the browser says how much', () => {
    expect(hasRoom({}, 1e9)).toBe(true);
    expect(hasRoom({ usage: 0, quota: 100e6 }, 50e6)).toBe(true);
    expect(hasRoom({ usage: 60e6, quota: 100e6 }, 40e6)).toBe(false);
  });

  it('counts a game by its pack, not by what else sits in its folder', () => {
    const f = (path: string) => ({ path, wire: 1, stored: 1 });
    const files = [
      f('games/originals/realm/realm.zip'),
      f('games/originals/realm/walkthrough.json.gz'),
      f('games/catalog.json'),
      f('assets/a.js'),
      f('games/gameware/glub/glub.zip'),
      f('games/originals/kitjump/kitjump.zpart'),
      f('games/shared/0123456789abcdef01234567.bin'),
    ];
    expect(gameCount({ files })).toBe(3);
  });
});
