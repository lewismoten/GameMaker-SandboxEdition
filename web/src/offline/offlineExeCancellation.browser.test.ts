// Real Cache Storage/Web Locks regressions for EXE input ownership and the publication boundary.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import type { TextKeys } from '../retro/text/textInput';
import type { readOfflineCopy } from './archiveStore';

interface CancellationFixture {
  keys: TextKeys;
  readOfflineCopy: typeof readOfflineCopy;
  start: () => void;
  release: () => void;
  holdPublication: () => void;
  holdPersistence: () => void;
}

it.each([
  ['lock', 'Escape'],
  ['control-cache', 'Escape'],
  ['control-cache', 'Stop'],
  ['persistence', 'Stop'],
  ['persistence', 'Escape'],
] as const)(
  'keeps the OLD copy after %s cancellation with %s and accepts the next prompt input',
  async (boundary, action) => {
    const file = (path: string, body: string) => ({
      path,
      tier: 'core',
      wire: body.length,
      stored: body.length,
      sha256: createHash('sha256').update(body).digest('hex'),
    });
    const old = { version: 'OLD', shell: [], files: [file('old.txt', 'old')] };
    const replacement = { version: 'NEW', shell: [], files: [file('new.txt', 'new')] };
    const { outputFiles } = await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          import { runOfflineExe } from './src/offline/offlineExe';
          import { TextKeys, ProgramAborted, readLine } from './src/retro/text/textInput';
          import { installFiles, readOfflineCopy, offlineNames } from './src/offline/archiveStore';
          const base = new URL('./', location.href).href;
          await installFiles(base, ${JSON.stringify(old)}, [], ['core'], () => {}, new AbortController().signal);
          const keys = new TextKeys();
          keys.attach(document);
          const state = document.body.dataset;
          const screen = {
            cursorX: 0, cursorY: 0, print() {},
            gameMakerColors() {}, fill() {}, window() {}, resetPalette() {}, clear() {},
            write(x, y, a, text) {
              if (text.includes('Core is always included')) {
                state.phase = 'menu';
                state.menus = String(Number(state.menus || 0) + 1);
              }
              if (text.includes('Esc Stop')) state.phase = 'download';
            }
          };
          Object.assign(window, {
            keys, readOfflineCopy,
            holdPersistence() {
              navigator.storage.persist = () => new Promise(resolve => {
                state.held = 'yes';
                window.release = () => { resolve(false); state.persistenceDelivered = 'yes'; };
              });
            },
            holdPublication() {
              const open = caches.open.bind(caches);
              let controlOpens = 0;
              caches.open = async (name) => {
                // makeOffline reads the pointer first and opens control again to publish.
                if (name === offlineNames(base).control && ++controlOpens === 2) {
                  state.held = 'yes';
                  await new Promise(resolve => window.release = resolve);
                }
                return open(name);
              };
              window.restoreOpen = () => caches.open = open;
            },
            start() {
              void (async () => {
                try {
                  await runOfflineExe({ screen, keys });
                  state.exited = 'normally';
                } catch (error) {
                  if (!(error instanceof ProgramAborted)) throw error;
                  state.exited = 'stopped';
                }
                window.restoreOpen?.();
                keys.resume();
                state.prompt = 'yes';
                state.command = await readLine(screen, keys);
              })().catch(error => state.error = String(error));
            }
          });
          state.ready = 'yes';`,
      },
      bundle: true,
      write: false,
      format: 'esm',
      define: { 'import.meta.env.PROD': 'true' },
      loader: { '.css': 'empty' },
      outfile: 'app.js',
    });
    let replacementFetches = 0;
    const server = createServer((req, res) => {
      if (req.url === '/new.txt') replacementFetches++;
      const body =
        req.url === '/app.js'
          ? outputFiles[0].text
          : req.url === '/offline.json'
            ? JSON.stringify(replacement)
            : req.url === '/old.txt'
              ? 'old'
              : req.url === '/new.txt'
                ? 'new'
                : '<!doctype html><title>EXE cancellation fixture</title><script type="module" src="/app.js"></script>';
      res
        .writeHead(200, { 'Content-Type': req.url?.endsWith('.js') ? 'text/javascript' : req.url?.endsWith('.json') ? 'application/json' : 'text/html' })
        .end(body);
    });
    const browser = await chromium.launch();
    try {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const port = (server.address() as AddressInfo).port;
      expect(port).not.toBe(5173);
      const base = `http://127.0.0.1:${port}/`;
      const page = await browser.newPage();
      if (boundary === 'lock') await page.clock.install();
      await page.goto(base);
      await page.waitForFunction(() => document.body.dataset.ready === 'yes');
      const before = await page.evaluate((base) => (window as unknown as CancellationFixture).readOfflineCopy(base), base);
      expect(before?.version).toBe('OLD');
      await page.evaluate(() => (window as unknown as CancellationFixture).start());
      await page.waitForFunction(() => document.body.dataset.phase === 'menu');
      const lock = 'gm-offline:' + base;
      if (boundary === 'lock') {
        await page.evaluate((lock) => {
          void navigator.locks.request(lock, () => new Promise<void>((resolve) => ((window as unknown as CancellationFixture).release = resolve)));
        }, lock);
        await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.map((l) => l.name))).toContain(lock);
      } else if (boundary === 'control-cache') await page.evaluate(() => (window as unknown as CancellationFixture).holdPublication());
      else await page.evaluate(() => (window as unknown as CancellationFixture).holdPersistence());
      await page.keyboard.press('y');
      await page.waitForFunction(() => document.body.dataset.phase === 'download');
      if (boundary === 'lock') {
        await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.map((l) => l.name))).toContain(lock);
        await page.keyboard.press('r');
        // Reproduce input held longer than the former 50 ms polling interval.
        await page.clock.runFor(100);
      } else await page.waitForFunction(() => document.body.dataset.held === 'yes');
      if (action === 'Stop') await page.evaluate(() => (window as unknown as CancellationFixture).keys.abort());
      else await page.keyboard.press('Escape');
      if (boundary === 'control-cache') await page.evaluate(() => (window as unknown as CancellationFixture).release());
      if (action === 'Escape') {
        await page.waitForFunction(() => Number(document.body.dataset.menus) >= 2, undefined, { timeout: 1500 });
        // No stale R may have queued a removal behind the held lock.
        expect(await page.evaluate(async () => (await navigator.locks.query()).pending?.map((l) => l.name))).not.toContain(lock);
        await page.keyboard.press('q');
      }
      await page.waitForFunction(() => document.body.dataset.prompt === 'yes', undefined, { timeout: 1500 });
      if (boundary === 'persistence') {
        expect(await page.evaluate(() => [localStorage.getItem('gm-offline'), localStorage.getItem('gm-offline-tiers')])).toEqual([null, null]);
        await page.evaluate(() => (window as unknown as CancellationFixture).release());
        await page.waitForFunction(() => document.body.dataset.persistenceDelivered === 'yes');
        expect(await page.evaluate(() => [localStorage.getItem('gm-offline'), localStorage.getItem('gm-offline-tiers')])).toEqual([null, null]);
      }
      expect(await page.evaluate(() => document.body.dataset.exited)).toBe(action === 'Stop' ? 'stopped' : 'normally');
      if (boundary === 'lock') await page.evaluate(() => (window as unknown as CancellationFixture).release());
      await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.map((l) => l.name))).not.toContain(lock);
      expect(await page.evaluate((base) => (window as unknown as CancellationFixture).readOfflineCopy(base), base)).toEqual(before);
      expect(await page.evaluate(async (cache) => (await (await caches.open(cache!)).match('./old.txt'))?.text(), before?.cache)).toBe('old');
      expect(replacementFetches).toBe(boundary === 'control-cache' ? 1 : 0);
      await page.keyboard.type('dir');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.body.dataset.command === 'dir');
      expect(await page.evaluate(() => document.body.dataset.error)).toBeUndefined();
    } finally {
      try {
        await browser.close();
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  },
  30000,
);
