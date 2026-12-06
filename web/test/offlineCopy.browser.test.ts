// Exercise the published registration and dialog against a real worker and no HTTP cache.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { siteWorkerSource } from '../src/siteWorker';

interface OfflineFixture {
  offlineStatus: typeof import('../src/offline/offlineCopy').offlineStatus;
  makeOffline: typeof import('../src/offline/offlineCopy').makeOffline;
  removeOffline: typeof import('../src/offline/offlineCopy').removeOffline;
  readOfflineCopy: typeof import('../src/offline/archiveStore').readOfflineCopy;
  streamHostedGame: typeof import('../src/project/streamGame').streamHostedGame;
  loadAchievements: typeof import('../src/achievements/store').loadAchievements;
}

it.each([
  ['during', 'reload'],
  ['before', 'dismiss'],
  ['before', 'cancel'],
  ['before', 'remove-cancel'],
  ['before', 'updating'],
  ['superseded', 'reload'],
] as const)(
  'handles a worker installed %s Retry with the %s action',
  async (installed, action) => {
    const { outputFiles } = await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
        import { registerServiceWorker } from './src/offline';
        import { openOfflineDialog } from './src/offline/offlineDialog';
        registerServiceWorker();
        document.addEventListener('keydown', (event) => {
          if (event.key === 'Escape') document.documentElement.dataset.escaped = 'true';
        });
        document.querySelector('button').onclick = openOfflineDialog;`,
      },
      bundle: true,
      write: false,
      format: 'esm',
      define: { 'import.meta.env.PROD': 'true' },
      loader: { '.css': 'empty' },
      outfile: 'app.js',
    });
    const html = '<!doctype html><title>Replacement worker fixture</title><button>Play offline</button><script type="module" src="./app.js"></script>';
    let worker = siteWorkerSource({ version: 'replacement', precache: ['install.txt'], groups: {}, assets: [] });
    const payload = 'saved file';
    const inventory = JSON.stringify({
      version: 'replacement',
      shell: [],
      files: [{ path: 'file.txt', tier: 'core', wire: payload.length, stored: payload.length, sha256: createHash('sha256').update(payload).digest('hex') }],
    });
    let serveWorker = false;
    let workerHeld = false;
    let releaseActivation!: () => void;
    const activationGate = new Promise<void>((resolve) => (releaseActivation = resolve));
    let releaseInstall!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseInstall = resolve;
    });
    const server = createServer(async (req, res) => {
      const path = req.url?.slice('/site/'.length);
      let body: string | undefined;
      if (path === 'bootstrap.html') body = '<!doctype html><title>Old worker setup</title>';
      if (path === 'play.html') body = html;
      if (path === 'app.js') body = outputFiles[0].text;
      if (path === 'offline.json') body = inventory;
      if (path === 'file.txt') body = payload;
      if (path === 'old.js')
        body =
          "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim())); self.addEventListener('message', e => { if (e.data === 'hold') e.waitUntil(fetch('./hold.txt')); });";
      if (path === 'hold.txt') {
        workerHeld = true;
        await activationGate;
        body = 'released';
      }
      if (path === 'sw.js' && serveWorker) body = worker;
      if (path === 'install.txt') {
        await gate;
        body = 'installed';
      }
      const type = path?.endsWith('.js') ? 'text/javascript' : path?.endsWith('.json') ? 'application/json' : 'text/html';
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
      // A play page suppresses the background update notice: the modal must offer its own action.
      await page.goto(base + 'play.html');
      let navigations = 0;
      page.on('framenavigated', () => navigations++);
      await page.getByRole('button', { name: 'Play offline' }).click();
      const dialog = page.getByRole('dialog');
      const status = dialog.getByRole('status');
      await status.filter({ hasText: 'Offline play could not start' }).waitFor();
      await dialog.getByRole('button', { name: /^Download / }).click();
      await dialog.getByRole('button', { name: 'Retry offline play' }).waitFor();
      await dialog.getByRole('button', { name: 'Remove offline copies' }).waitFor();
      serveWorker = true;
      if (installed !== 'during') {
        releaseInstall();
        await page.evaluate(() => navigator.serviceWorker.register('./sw.js'));
        await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state)).toBe('installed');
      }
      await dialog.getByRole('button', { name: 'Retry offline play' }).press('Enter');
      if (installed === 'during') {
        await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.installing?.state)).toBe('installing');
        // Keyboard Retry keeps Escape inside the modal even while installation is held.
        expect(await dialog.locator('.modal-close').evaluate((el) => el === document.activeElement)).toBe(true);
        await page.keyboard.press('Escape');
        expect(await dialog.count()).toBe(0);
        expect(await page.evaluate(() => document.documentElement.dataset.escaped)).toBeUndefined();
        await page.getByRole('button', { name: 'Play offline' }).click();
        releaseInstall();
      }
      const reload = dialog.getByRole('button', { name: 'Reload for offline play' });
      await reload.waitFor({ timeout: 5000 });
      expect(await status.textContent()).toContain('Reload');
      expect(await status.textContent()).not.toContain('Ready offline');
      expect(await dialog.getByRole('button', { name: 'Retry offline play' }).count()).toBe(0);
      expect(await page.locator('.gm-update').count()).toBe(0);
      expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(base + 'old.js');
      expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state)).toBe('installed');
      expect(navigations).toBe(0);
      if (installed === 'superseded') {
        await page.evaluate(async () => {
          (window as unknown as { firstWorker: ServiceWorker | null }).firstWorker = (await navigator.serviceWorker.getRegistration())!.waiting;
        });
        worker = siteWorkerSource({ version: 'replacement-two', precache: [], groups: {}, assets: [] });
        await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
        await expect.poll(() => page.evaluate(() => (window as unknown as { firstWorker: ServiceWorker }).firstWorker.state)).toBe('redundant');
        await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state)).toBe('installed');
        await page.evaluate(async () => {
          const second = (await navigator.serviceWorker.getRegistration())!.waiting;
          // eslint-disable-next-line @typescript-eslint/unbound-method -- forward the original receiver below.
          const post = ServiceWorker.prototype.postMessage;
          ServiceWorker.prototype.postMessage = function (message: unknown) {
            if ((message as { type?: string })?.type === 'skip-waiting') sessionStorage.setItem('reloadTarget', this === second ? 'second' : 'first');
            post.call(this, message);
          };
        });
      }
      if (action === 'remove-cancel') {
        // Removal owns the controls until both the lock and its status refresh finish.
        const lock = 'gm-offline:' + base;
        await page.evaluate((lock) => {
          void navigator.locks.request(lock, () => new Promise<void>((resolve) => ((window as unknown as { releaseLock: () => void }).releaseLock = resolve)));
        }, lock);
        await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.map((l) => l.name))).toContain(lock);
        await dialog.getByRole('button', { name: 'Remove offline copies' }).press('Enter');
        await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.map((l) => l.name))).toContain(lock);
        expect(await reload.count()).toBe(0);
        expect(await dialog.getByRole('button', { name: /^Download / }).count()).toBe(0);
        expect(await dialog.locator('input').count()).toBe(0);
        expect(await status.textContent()).toBe('Removing offline copies…');
        await page.evaluate(() => (window as unknown as { releaseLock: () => void }).releaseLock());
        await status.filter({ hasText: 'Removed the prepared copy.' }).waitFor();
        await reload.waitFor();
      }
      if (action === 'updating') {
        await page.evaluate(() => navigator.serviceWorker.controller!.postMessage('hold'));
        await expect.poll(() => workerHeld).toBe(true);
        await reload.press('Enter');
        await status.filter({ hasText: 'Updating…' }).waitFor();
        expect(await dialog.getByRole('button', { name: 'Cancel' }).count()).toBe(0);
        expect(await dialog.locator('.modal-close').evaluate((el) => el === document.activeElement)).toBe(true);
        expect(navigations).toBe(0);
        await Promise.all([page.waitForEvent('load', { timeout: 5000 }), Promise.resolve().then(releaseActivation)]);
        expect(navigations).toBe(1);
        return;
      }
      if (action !== 'reload') {
        await page.evaluate(() => {
          const sw = navigator.serviceWorker;
          const original = sw.getRegistration.bind(sw);
          const lookups: (() => void)[] = [];
          (window as unknown as { releaseLookup: () => void }).releaseLookup = () => lookups.forEach((release) => release());
          sw.getRegistration = (...args) =>
            new Promise((resolve, reject) => {
              lookups.push(() => void original(...args).then(resolve, reject));
            });
          // eslint-disable-next-line @typescript-eslint/unbound-method -- forwarded with the original receiver.
          const post = ServiceWorker.prototype.postMessage;
          ServiceWorker.prototype.postMessage = function (message: unknown) {
            if ((message as { type?: string })?.type === 'skip-waiting') document.documentElement.dataset.lateActivation = 'yes';
            post.call(this, message);
          };
        });
        await reload.press('Enter');
        if (action === 'remove-cancel') {
          await dialog.getByRole('button', { name: 'Cancel' }).press('Enter');
          await status.filter({ hasText: 'Reload canceled.' }).waitFor();
          await reload.press('Enter');
        }
        if (action === 'cancel' || action === 'remove-cancel') {
          await page.keyboard.press('Tab');
          expect(await dialog.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement)).toBe(true);
          await page.keyboard.press('Enter');
          await status.filter({ hasText: 'Reload canceled.' }).waitFor();
          expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
        }
        await page.keyboard.press('Escape');
        expect(await dialog.count()).toBe(0);
        expect(await page.evaluate(() => document.documentElement.dataset.escaped)).toBeUndefined();
        await page.evaluate(() => (window as unknown as { releaseLookup: () => void }).releaseLookup());
        await page.waitForTimeout(250);
        expect(await page.evaluate(() => document.documentElement.dataset.lateActivation)).toBeUndefined();
        expect(navigations).toBe(0);
        return;
      }
      await Promise.all([page.waitForEvent('load', { timeout: 5000 }), reload.press('Enter')]);
      expect(navigations).toBe(1);
      if (installed === 'superseded') expect(await page.evaluate(() => sessionStorage.getItem('reloadTarget'))).toBe('second');
      expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(base + 'sw.js');
      await page.getByRole('button', { name: 'Play offline' }).click();
      await status.filter({ hasText: 'Ready offline' }).waitFor();
      expect(await dialog.getByRole('button', { name: /Retry offline play|Reload for offline play/ }).count()).toBe(0);
    } finally {
      releaseInstall();
      releaseActivation();
      try {
        await browser.close();
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  },
  30000,
);

it.each(['kept', 'removed', 'replaced'] as const)(
  'rechecks a copy %s during activation',
  async (change) => {
    const { outputFiles } = await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
        import { registerServiceWorker } from './src/offline';
        import { offlineStatus, makeOffline, removeOffline } from './src/offline/offlineCopy';
        import { readOfflineCopy } from './src/offline/archiveStore';
        import { streamHostedGame } from './src/project/streamGame';
        import { loadAchievements } from './src/achievements/store';
        import { openOfflineDialog } from './src/offline/offlineDialog';
        Object.assign(window, { offlineStatus, makeOffline, removeOffline, readOfflineCopy, streamHostedGame, loadAchievements });
        registerServiceWorker();
        document.querySelector('button').onclick = openOfflineDialog;`,
      },
      bundle: true,
      write: false,
      format: 'esm',
      define: { 'import.meta.env.PROD': 'true' },
      loader: { '.css': 'empty' },
      outfile: 'app.js',
    });
    const html = '<!doctype html><title>Offline fixture</title><button>Play offline</button><script type="module" src="./app.js"></script>';
    const packPath = 'games/fixture/game.gmpak';
    const files = new Map<string, string | Uint8Array>([
      ['index.html', html],
      ['app.js', outputFiles[0].text],
      [packPath, gzipSync(encodePack([['v.gif', Uint8Array.of(42)]]))],
      ['speech.ogg', 'optional speech'],
    ]);
    const inventory = JSON.stringify({
      version: 'one',
      shell: [],
      files: [...files].map(([path, body]) => ({
        path,
        tier: path === 'speech.ogg' ? 'speech' : 'core',
        wire: Buffer.byteLength(body),
        stored: Buffer.byteLength(body),
        sha256: createHash('sha256').update(body).digest('hex'),
      })),
    });
    const worker = siteWorkerSource({ version: 'one', precache: ['install.txt'], groups: {}, assets: [] });
    let serveWorker = false;
    let workerFailures = 0;
    let releaseInstall!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseInstall = resolve;
    });
    const server = createServer(async (req, res) => {
      const path = req.url?.slice('/site/'.length) || 'index.html';
      let body = files.get(path);
      if (path === 'offline.json') body = inventory;
      if (path === 'sw.js') {
        if (serveWorker) body = worker;
        else workerFailures++;
      }
      if (path === 'install.txt') {
        await gate;
        body = 'installed';
      }
      const type = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.json') ? 'application/json' : 'text/html';
      res.writeHead(body === undefined ? 404 : 200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
    });
    const browser = await chromium.launch();
    try {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/site/`;
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(base);
      await page.getByRole('button', { name: 'Play offline' }).click();
      const dialog = page.getByRole('dialog');
      const status = dialog.getByRole('status');
      await status.filter({ hasText: 'Offline play could not start' }).waitFor();
      expect(workerFailures).toBe(1);
      expect(await page.evaluate(() => navigator.serviceWorker.getRegistration())).toBeUndefined();
      const tier = dialog.locator('.offline-tiers input:not(:disabled)').first();
      await tier.focus();
      await page.keyboard.press('Space');
      expect(await dialog.locator('.modal-close').evaluate((el) => el === document.activeElement)).toBe(true);
      await dialog.getByRole('button', { name: 'Retry offline play' }).waitFor();
      // Capture even a short-lived success announcement between download completion and the status refresh.
      await status.evaluate((el) => {
        new MutationObserver((records) => {
          for (const record of records) {
            if ([...record.addedNodes].some((node) => node.textContent?.includes('Ready offline'))) el.setAttribute('data-announced-ready', 'true');
          }
        }).observe(el, { childList: true });
      });
      await dialog.getByRole('button', { name: /^Download / }).click();
      await dialog.getByRole('button', { name: 'Remove offline copies' }).waitFor();
      expect(await status.textContent()).toContain('Offline play could not start');
      expect(await status.getAttribute('data-announced-ready')).toBeNull();
      const saved = await page.evaluate(async () => {
        const { ready, complete, missing } = await (
          window as unknown as { offlineStatus: typeof import('../src/offline/offlineCopy').offlineStatus }
        ).offlineStatus();
        return { ready, complete, missing: missing.length };
      });
      expect(saved).toEqual({ ready: false, complete: true, missing: 0 });
      expect(await dialog.getByRole('button', { name: /^Download / }).count()).toBe(0);
      await context.setOffline(true);
      await expect(page.reload()).rejects.toThrow(/ERR_INTERNET_DISCONNECTED/);

      // Retry the existing copy after the host recovers. Hold the worker's install event open.
      await context.setOffline(false);
      await page.goto(base);
      await page.getByRole('button', { name: 'Play offline' }).click();
      const retry = dialog.getByRole('button', { name: 'Retry offline play' });
      await retry.waitFor();
      // Reload above clears the download from resource timing, so activation cannot copy
      // the archive into the browsing cache and accidentally hide its removal.
      expect(await page.evaluate((path) => performance.getEntriesByType('resource').some((e) => e.name.endsWith(path)), packPath)).toBe(false);
      await status.evaluate((el) => {
        new MutationObserver((records) => {
          if (records.some((record) => [...record.addedNodes].some((node) => node.textContent?.includes('Ready offline'))))
            el.setAttribute('data-announced-ready', 'true');
        }).observe(el, { childList: true });
        // Identify the actual worker readiness check, after file verification has finished.
        // eslint-disable-next-line @typescript-eslint/unbound-method -- forwarded with the original target below
        const original = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function (type, listener, options) {
          if (this instanceof ServiceWorker && type === 'statechange' && typeof options === 'object' && options.signal)
            document.documentElement.dataset.workerCheck = 'started';
          return original.call(this, type, listener, options);
        };
      });
      const other = await context.newPage();
      await other.goto(base);
      const replacement = await other.evaluate(() => (window as unknown as OfflineFixture).offlineStatus(['core', 'speech']));
      serveWorker = true;
      await retry.click();
      expect(await dialog.locator('.modal-close').evaluate((el) => el === document.activeElement)).toBe(true);
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.workerCheck)).toBe('started');
      expect(await status.textContent()).not.toContain('Ready offline');
      if (change === 'removed') {
        await other.evaluate((s) => (window as unknown as OfflineFixture).removeOffline(s), replacement);
        expect(await other.evaluate((base) => (window as unknown as OfflineFixture).readOfflineCopy(base), base)).toBeUndefined();
      } else if (change === 'replaced') {
        expect(await other.evaluate((s) => (window as unknown as OfflineFixture).makeOffline(s, () => {}, new AbortController().signal), replacement)).toEqual({
          ok: true,
        });
        expect((await other.evaluate((base) => (window as unknown as OfflineFixture).readOfflineCopy(base), base))?.tiers).toEqual(['core', 'speech']);
      }
      releaseInstall();
      if (change === 'kept') await status.filter({ hasText: 'Ready offline' }).waitFor();
      else {
        await expect.poll(async () => (await status.textContent())?.startsWith('Checking')).toBe(false);
        expect(await status.textContent()).not.toContain('Ready offline');
        expect(await status.getAttribute('data-announced-ready')).toBeNull();
        await dialog.getByRole('button', { name: /^Download / }).waitFor({ timeout: 5000 });
        const current = await page.evaluate(async () => {
          const api = window as unknown as OfflineFixture;
          const { ready, complete, missing } = await api.offlineStatus(['core']);
          const earned = !!(await api.loadAchievements()).unlocked['offline-copy'];
          return { ready, complete, missing: missing.map((f) => f.path), earned };
        });
        expect(current).toEqual({ ready: false, complete: false, missing: change === 'removed' ? ['index.html', packPath] : [], earned: false });
      }
      expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state)).toBe('activated');
      await context.setOffline(true);
      const members = await page.evaluate(async () => {
        const game = (window as unknown as OfflineFixture).streamHostedGame({
          id: 'fixture',
          title: 'Fixture',
          kind: 'gameware',
          path: 'games/fixture/',
          pack: 'game.gmpak',
          files: ['v.gif'],
          gam: null,
        });
        await game.done;
        return game.files.names().map((name) => [name, [...game.files.get(name)!]]);
      });
      expect(members).toEqual(change === 'removed' ? [] : [['v.gif', [42]]]);
      if (change !== 'kept') return;
      const response = await page.reload();
      expect(response?.fromServiceWorker()).toBe(true);
      expect(response?.status()).toBe(200);
      await page.getByRole('button', { name: 'Play offline' }).click();
      await status.filter({ hasText: 'Ready offline' }).waitFor();
    } finally {
      releaseInstall();
      try {
        await browser.close();
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  },
  30000,
);

it('explains a CSP-blocked worker without offering an ineffective Retry', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { registerServiceWorker } from './src/offline';
        import { openOfflineDialog } from './src/offline/offlineDialog';
        registerServiceWorker();
        document.querySelector('button').onclick = openOfflineDialog;`,
    },
    bundle: true,
    write: false,
    format: 'esm',
    define: { 'import.meta.env.PROD': 'true' },
    loader: { '.css': 'empty' },
    outfile: 'app.js',
  });
  let workerRequests = 0;
  const server = createServer((req, res) => {
    const path = req.url;
    if (path === '/sw.js') workerRequests++;
    const body =
      path === '/app.js'
        ? outputFiles[0].text
        : path === '/offline.json'
          ? JSON.stringify({ version: 'blocked', shell: [], files: [] })
          : '<!doctype html><title>Policy fixture</title><button>Play offline</button><script type="module" src="./app.js"></script>';
    res
      .writeHead(200, {
        'Content-Type': path?.endsWith('.js') ? 'text/javascript' : path?.endsWith('.json') ? 'application/json' : 'text/html',
        'Content-Security-Policy': "worker-src 'none'",
      })
      .end(body);
  });
  const browser = await chromium.launch();
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
    for (let visit = 0; visit < 2; visit++) {
      await page.getByRole('button', { name: 'Play offline' }).click();
      const dialog = page.getByRole('dialog');
      await expect.poll(() => dialog.getByRole('status').textContent()).toMatch(/blocked.*(browser|site)/i);
      expect(await dialog.getByRole('button', { name: /Retry/ }).count()).toBe(0);
      await page.keyboard.press('Escape');
    }
    expect(workerRequests).toBe(0);
  } finally {
    try {
      await browser.close();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
}, 30000);
