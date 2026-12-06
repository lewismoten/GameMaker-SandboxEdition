// EXE retry/reload choices, real-worker activation, and Escape during status checks.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { afterEach, expect, it, vi } from 'vitest';
import { requestOfflineReload, startOfflineWorker } from '../offline';
import { ProgramAborted, TextKeys, key } from '../retro/text/textInput';
import type { Ui } from '../retro/text/textUi';
import { siteWorkerSource } from '../siteWorker';
import { offlineStatus, type OfflineStatus } from './offlineCopy';
import { runOfflineExe } from './offlineExe';

vi.mock('../offline', () => ({ requestOfflineReload: vi.fn(), startOfflineWorker: vi.fn() }));
vi.mock('./offlineCopy', () => ({ offlineStatus: vi.fn(), hasRoom: () => true, sizeText: () => '1 KB' }));
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('keeps plain Retry as a re-check without a waiting worker and ignores Reload', async () => {
  const status = { supported: true, tiers: ['core'], workerProblem: 'Try again', storedMissing: 0 } as OfflineStatus;
  vi.mocked(offlineStatus).mockResolvedValue(status);
  const screen = { gameMakerColors: vi.fn(), fill: vi.fn(), write: vi.fn(), window: vi.fn(), resetPalette: vi.fn(), clear: vi.fn() };
  const keys = ['l', 't', 'Escape'];
  await runOfflineExe({ screen, keys: { poll: () => undefined, next: () => Promise.resolve(key(keys.shift()!)) } } as unknown as Ui);
  expect(startOfflineWorker).toHaveBeenCalledOnce();
  expect(offlineStatus).toHaveBeenCalledTimes(2);
  expect(offlineStatus).toHaveBeenLastCalledWith(['core']);
  expect(requestOfflineReload).not.toHaveBeenCalled();
  const text = screen.write.mock.calls.map((call) => call[3] as string).join('\n');
  expect(text).toContain('T Retry offline play');
  expect(text).not.toContain('L Reload offline play');
});

it.each([
  ['abort', 'before'],
  ['abort', 'enqueued'],
  ['Escape', 'before'],
  ['Escape', 'enqueued'],
] as const)('cancels a pending reload with %s when registration is %s resolution', async (action, ordering) => {
  vi.useFakeTimers();
  const offline = await vi.importActual<typeof import('../offline')>('../offline');
  vi.mocked(requestOfflineReload).mockImplementation(offline.requestOfflineReload);
  const postMessage = vi.fn();
  const reload = vi.fn();
  const waiting: Pick<ServiceWorker, 'scriptURL' | 'postMessage'> = { scriptURL: 'https://example.com/site/sw.js', postMessage };
  const registration = { scope: 'https://example.com/site/', waiting };
  vi.mocked(offlineStatus).mockResolvedValue({
    supported: true,
    tiers: ['core'],
    workerProblem: 'Reload',
    waitingWorker: waiting as ServiceWorker,
  } as OfflineStatus);
  let releaseLookup!: () => void;
  const getRegistration = vi.fn(() => new Promise((resolve) => (releaseLookup = () => resolve(registration))));
  vi.stubGlobal('location', { href: 'https://example.com/site/play.html', reload });
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });

  const screen = { gameMakerColors: vi.fn(), fill: vi.fn(), write: vi.fn(), window: vi.fn(), resetPalette: vi.fn(), clear: vi.fn() };
  const keys = new TextKeys();
  keys.push(key('l'));
  const stopped = vi.fn();
  const run = runOfflineExe({ screen, keys } as unknown as Ui).catch(stopped);
  await vi.advanceTimersByTimeAsync(0);
  expect(getRegistration).toHaveBeenCalledOnce();
  const frames = screen.window.mock.calls.length;
  if (ordering === 'enqueued') releaseLookup();
  if (action === 'abort') keys.abort();
  else keys.push(key('Escape'));
  if (ordering === 'before') releaseLookup();
  // No poll interval passes between cancellation and lookup delivery.
  await vi.advanceTimersByTimeAsync(0);
  if (action === 'abort') {
    expect(stopped).toHaveBeenCalledWith(expect.any(ProgramAborted));
    expect(screen.window).toHaveBeenCalledTimes(frames);
  } else {
    expect(screen.write.mock.calls.some((call) => String(call[3]).includes('Reload canceled.'))).toBe(true);
    keys.push(key('q'));
  }
  expect(vi.getTimerCount()).toBe(0);
  await run;

  releaseLookup();
  await vi.advanceTimersByTimeAsync(0);
  expect(postMessage).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
  keys.resume();
  keys.push(key('x'));
  expect(keys.poll()?.key).toBe('x');
  keys.push(key('Escape'));
  expect(keys.poll()?.key).toBe('Escape');
});

it.each(['abort', 'Escape'])('observes %s already present when the reload interruption watcher is installed', async (action) => {
  vi.mocked(offlineStatus).mockResolvedValue({ supported: true, tiers: ['core'], waitingWorker: {}, workerProblem: 'Reload' } as OfflineStatus);
  vi.mocked(requestOfflineReload).mockImplementation(async (signal) => {
    expect(signal.aborted).toBe(true);
    return false;
  });
  const keys = new TextKeys();
  keys.push(key('l'));
  const screen = {
    gameMakerColors() {},
    fill() {},
    window() {},
    resetPalette() {},
    clear() {},
    write(_x: number, _y: number, _attr: number, text: string) {
      if (!text.includes('Checking for the offline update...')) return;
      if (action === 'abort') keys.abort();
      else {
        keys.push(key('Escape'));
        keys.push(key('q'));
      }
    },
  };
  const run = runOfflineExe({ screen, keys } as unknown as Ui);
  if (action === 'abort') await expect(run).rejects.toBeInstanceOf(ProgramAborted);
  else await run;
  expect(requestOfflineReload).toHaveBeenCalledOnce();
});

it('activates an installed replacement and reloads once only after the EXE Reload key', async () => {
  // Bundle the actual modules: Vitest's unit mocks above do not enter this browser fixture.
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { registerServiceWorker } from './src/offline';
        import { runOfflineExe } from './src/offline/offlineExe';
        import { TextKeys } from './src/retro/text/textInput';
        registerServiceWorker();
        window.runExe = async (keys) => {
          window.screens = [];
          let rows = [];
          const screen = {
            gameMakerColors() {}, fill() { rows = []; }, write(x, y, a, text) { rows.push(text); },
            window() {}, resetPalette() {}, clear() {}
          };
          const input = window.exeKeys = new TextKeys();
          input.next = async () => { window.screens.push(rows.join('\\n')); return { key: keys.shift() || 'Escape' }; };
          input.attach(document);
          try { await runOfflineExe({ screen, keys: input }); }
          finally { input.detach(); }
        };`,
    },
    bundle: true,
    write: false,
    format: 'esm',
    define: { 'import.meta.env.PROD': 'true' },
    loader: { '.css': 'empty' },
    outfile: 'app.js',
  });
  const worker = siteWorkerSource({ version: 'exe-replacement', precache: [], groups: {}, assets: [] });
  const files: Record<string, string> = {
    'bootstrap.html': '<!doctype html><title>Old worker setup</title>',
    'play.html': '<!doctype html><title>EXE worker fixture</title><script type="module" src="./app.js"></script>',
    'app.js': outputFiles[0].text,
    'offline.json': JSON.stringify({ version: 'exe-replacement', shell: [], files: [] }),
    'old.js': "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));",
    'sw.js': worker,
  };
  const server = createServer((req, res) => {
    const path = req.url?.slice('/site/'.length) ?? '';
    const body = files[path];
    const type = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.json') ? 'application/json' : 'text/html';
    res.writeHead(body === undefined ? 404 : 200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
  });
  const browser = await chromium.launch();
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/site/`;
    const page = await browser.newPage();
    await page.goto(base + 'bootstrap.html');
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('./old.js');
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(base + 'old.js');
    await page.goto(base + 'play.html');
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state)).toBe('installed');
    let navigations = 0;
    page.on('framenavigated', () => navigations++);
    await page.evaluate(() => {
      sessionStorage.setItem('activations', '0');
      // eslint-disable-next-line @typescript-eslint/unbound-method -- instrumentation forwards the worker as `this` below.
      const post = ServiceWorker.prototype.postMessage;
      ServiceWorker.prototype.postMessage = function (message: unknown) {
        if ((message as { type?: string })?.type === 'skip-waiting')
          sessionStorage.setItem('activations', String(Number(sessionStorage.getItem('activations')) + 1));
        post.call(this, message);
      };
    });
    type ExeFixture = { runExe: (keys: string[]) => Promise<void>; screens: string[] };
    // Retry cannot activate a waiting replacement, nor may merely opening or quitting the EXE.
    await page.evaluate(() => (window as unknown as ExeFixture).runExe(['T', 'Escape']));
    const screens = await page.evaluate(() => (window as unknown as ExeFixture).screens);
    expect(screens).toHaveLength(2);
    for (const screen of screens) {
      expect(screen).toContain('L Reload offline play');
      expect(screen).not.toContain('T Retry offline play');
      expect(screen).toContain('Reload to start offline play');
      expect(screen).toContain('This ends any game running on this page.');
    }
    expect(await page.evaluate(() => sessionStorage.getItem('activations'))).toBe('0');
    expect(navigations).toBe(0);
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(base + 'old.js');
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state)).toBe('installed');
    await page.evaluate(() => {
      const sw = navigator.serviceWorker;
      const original = sw.getRegistration.bind(sw);
      let calls = 0;
      const fixture = window as unknown as { releaseLookup?: () => void; restoreLookup: () => void };
      fixture.restoreLookup = () => (sw.getRegistration = original);
      sw.getRegistration = (...args) => {
        if (++calls === 1) return original(...args);
        return new Promise((resolve, reject) => {
          fixture.releaseLookup = () => void original(...args).then(resolve, reject);
        });
      };
      void (window as unknown as ExeFixture).runExe(['l', 'Escape']).then(() => (document.documentElement.dataset.exeExited = 'yes'));
    });
    await expect.poll(() => page.evaluate(() => typeof (window as unknown as { releaseLookup?: unknown }).releaseLookup)).toBe('function');
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.exeExited)).toBe('yes');
    await page.evaluate(() => {
      const fixture = window as unknown as { releaseLookup: () => void; restoreLookup: () => void };
      fixture.releaseLookup();
      fixture.restoreLookup();
    });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => sessionStorage.getItem('activations'))).toBe('0');
    expect(navigations).toBe(0);
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => void (window as unknown as ExeFixture).runExe(['l']))]);
    expect(navigations).toBe(1);
    expect(await page.evaluate(() => sessionStorage.getItem('activations'))).toBe('1');
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(base + 'sw.js');
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL)).toBe(base + 'sw.js');
  } finally {
    try {
      await browser.close();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
}, 30000);

it('aborts and settles a queued download before leaving the EXE', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { runOfflineExe } from './src/offline/offlineExe';
        import { TextKeys, ProgramAborted } from './src/retro/text/textInput';
        import { readOfflineCopy } from './src/offline/archiveStore';
        const keys = new TextKeys();
        keys.attach(document);
        const screen = {
          gameMakerColors() {}, fill() {}, window() {}, resetPalette() {}, clear() {},
          write(x, y, a, text) { if (text.includes('Core is always included')) document.body.dataset.menu = 'yes'; }
        };
        Object.assign(window, { keys, readOfflineCopy });
        void runOfflineExe({ screen, keys }).then(
          () => document.body.dataset.exited = 'normally',
          (error) => document.body.dataset.exited = error instanceof ProgramAborted ? 'stopped' : String(error)
        );`,
    },
    bundle: true,
    write: false,
    format: 'esm',
    define: { 'import.meta.env.PROD': 'true' },
    loader: { '.css': 'empty' },
    outfile: 'app.js',
  });
  const payload = 'abc';
  let fetches = 0;
  const inventory = {
    version: 'stopped',
    shell: [],
    files: [{ path: 'file.txt', tier: 'core', wire: 3, stored: 3, sha256: createHash('sha256').update(payload).digest('hex') }],
  };
  const server = createServer((req, res) => {
    if (req.url === '/file.txt') fetches++;
    const body =
      req.url === '/app.js'
        ? outputFiles[0].text
        : req.url === '/offline.json'
          ? JSON.stringify(inventory)
          : req.url === '/file.txt'
            ? payload
            : '<!doctype html><title>EXE download fixture</title><script type="module" src="/app.js"></script>';
    res
      .writeHead(200, { 'Content-Type': req.url?.endsWith('.js') ? 'text/javascript' : req.url?.endsWith('.json') ? 'application/json' : 'text/html' })
      .end(body);
  });
  const browser = await chromium.launch();
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    const page = await browser.newPage();
    await page.goto(base);
    await page.waitForFunction(() => document.body.dataset.menu === 'yes');
    type DownloadFixture = {
      keys: TextKeys;
      releaseLock: () => void;
      readOfflineCopy: typeof import('./archiveStore').readOfflineCopy;
    };
    const lock = 'gm-offline:' + base;
    await page.evaluate((lock) => {
      void navigator.locks.request(lock, () => new Promise<void>((resolve) => ((window as unknown as DownloadFixture).releaseLock = resolve)));
    }, lock);
    await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.map((l) => l.name))).toContain(lock);
    await page.keyboard.press('y');
    await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.map((l) => l.name))).toContain(lock);
    await page.evaluate(() => (window as unknown as DownloadFixture).keys.abort());
    await page.waitForFunction(() => document.body.dataset.exited === 'stopped');
    expect(await page.evaluate(async () => (await navigator.locks.query()).pending?.map((l) => l.name))).not.toContain(lock);
    await page.evaluate(() => (window as unknown as DownloadFixture).releaseLock());
    await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.map((l) => l.name))).not.toContain(lock);
    expect(await page.evaluate((base) => (window as unknown as DownloadFixture).readOfflineCopy(base), base)).toBeUndefined();
    expect(fetches).toBe(0);
  } finally {
    try {
      await browser.close();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
}, 30000);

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
