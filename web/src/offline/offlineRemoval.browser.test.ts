// Dialog lifetimes and refresh failures against real committed copies, Cache Storage and Web Locks.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { siteWorkerSource } from '../siteWorker';
import type { readOfflineCopy } from './archiveStore';

declare const axe: typeof import('axe-core');

interface RemovalFixture {
  readOfflineCopy: typeof readOfflineCopy;
  release: () => void;
  failRefresh: () => void;
}

it.each(['reopen', 'refresh-error', 'reopened-refresh-error'] as const)(
  'keeps the removal outcome through %s',
  async (scenario) => {
    const inventory = {
      version: 'one',
      shell: [],
      files: [{ path: 'file.txt', tier: 'core', wire: 3, stored: 3, sha256: createHash('sha256').update('one').digest('hex') }],
    };
    const { outputFiles } = await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          import './src/editor/shell/editor.css';
          import './src/editor/shell/dialogsPhone.css';
          import { registerServiceWorker } from './src/offline';
          import { openOfflineDialog } from './src/offline/offlineDialog';
          import { installFiles, offlineNames, readOfflineCopy } from './src/offline/archiveStore';
          const base = new URL('./', location.href).href;
          registerServiceWorker();
          await navigator.serviceWorker.ready;
          await installFiles(base, ${JSON.stringify(inventory)}, [], ['core'], () => {}, new AbortController().signal);
          Object.assign(window, {
            readOfflineCopy,
            failRefresh() {
              const open = caches.open.bind(caches);
              let controlOpens = 0;
              caches.open = async (name) => {
                // Removal reads the pointer once; fail only the following inventory check.
                if (name === offlineNames(base).control && ++controlOpens === 2) {
                  document.body.dataset.refreshFailed = 'yes';
                  throw new DOMException('Inventory unavailable', 'UnknownError');
                }
                return open(name);
              };
            }
          });
          document.querySelector('button').onclick = () => void openOfflineDialog();
          document.body.dataset.ready = 'yes';`,
      },
      bundle: true,
      write: false,
      format: 'esm',
      define: { 'import.meta.env.PROD': 'true' },
      outfile: 'app.js',
    });
    const worker = siteWorkerSource({ version: 'one', precache: [], groups: {}, assets: [] });
    const server = createServer((req, res) => {
      const body =
        req.url === '/app.js'
          ? outputFiles[0].text
          : req.url === '/app.css'
            ? outputFiles.find((file) => file.path.endsWith('app.css'))!.text
            : req.url === '/sw.js'
              ? worker
              : req.url === '/offline.json'
                ? JSON.stringify(inventory)
                : req.url === '/file.txt'
                  ? 'one'
                  : '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Removal fixture</title><link rel="stylesheet" href="/app.css"><button>Play offline</button><script type="module" src="/app.js"></script>';
      res
        .writeHead(200, {
          'Content-Type': req.url?.endsWith('.css')
            ? 'text/css'
            : req.url?.endsWith('.js')
              ? 'text/javascript'
              : req.url?.endsWith('.json')
                ? 'application/json'
                : 'text/html',
          'Cache-Control': 'no-store',
        })
        .end(body);
    });
    const browser = await chromium.launch();
    try {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const port = (server.address() as AddressInfo).port;
      expect(port).not.toBe(5173);
      const base = `http://127.0.0.1:${port}/`;
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(base);
      await page.waitForFunction(() => document.body.dataset.ready === 'yes');
      await page.getByRole('button', { name: 'Play offline', exact: true }).click();
      const dialog = page.getByRole('dialog');
      const status = dialog.getByRole('status');
      await status.filter({ hasText: 'Ready offline' }).waitFor();
      expect((await page.evaluate((base) => (window as unknown as RemovalFixture).readOfflineCopy(base), base))?.version).toBe('one');
      const lock = 'gm-offline:' + base;
      // Hold the real lock in another tab without starting another app or copy.
      const owner = await context.newPage();
      await owner.route(base + 'owner', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Lock owner</title>' }));
      await owner.goto(base + 'owner');
      await owner.evaluate((lock) => {
        void navigator.locks.request(lock, () => new Promise<void>((resolve) => ((window as unknown as RemovalFixture).release = resolve)));
      }, lock);
      await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.map((l) => l.name))).toContain(lock);
      if (scenario !== 'reopen') await page.evaluate(() => (window as unknown as RemovalFixture).failRefresh());
      await dialog.getByRole('button', { name: 'Remove offline copies' }).click();
      await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.map((l) => l.name))).toContain(lock);
      if (scenario !== 'refresh-error') {
        await page.keyboard.press('Escape');
        expect(await dialog.count()).toBe(0);
        await page.getByRole('button', { name: 'Play offline', exact: true }).click();
        await status.filter({ hasText: 'Removing offline copies…' }).waitFor({ timeout: 1500 });
        expect(await status.textContent()).not.toContain('Ready offline');
        expect(await dialog.getByRole('button', { name: /Remove offline copies|^Download / }).count()).toBe(0);
      }
      await owner.evaluate(() => (window as unknown as RemovalFixture).release());
      if (scenario !== 'reopen') {
        await status.filter({ hasText: 'Could not check' }).waitFor({ timeout: 1500 });
        expect(await page.evaluate(() => document.body.dataset.refreshFailed)).toBe('yes');
        expect(await status.textContent()).toContain('Removed the prepared copy.');
        expect(await status.textContent()).not.toContain('Could not remove');
        expect(await dialog.getByRole('button', { name: /Remove offline copies|^Download / }).count()).toBe(0);
        expect(await page.evaluate((base) => (window as unknown as RemovalFixture).readOfflineCopy(base), base)).toBeUndefined();
        if (scenario === 'refresh-error') {
          await page.addScriptTag({ content: readFileSync('../node_modules/axe-core/axe.min.js', 'utf8') });
          for (const theme of ['light', 'dark']) {
            await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
            for (const width of [1440, 390, 375]) {
              await page.setViewportSize({ width, height: 812 });
              expect(await dialog.evaluate(async (el) => (await axe.run(el)).violations.map((rule) => rule.id))).toEqual([]);
              const layout = await dialog.evaluate((el) => ({
                fits: el.scrollHeight <= el.clientHeight,
                pageFits: document.documentElement.scrollWidth <= innerWidth,
                targets: [...el.querySelectorAll('button')].every((button) => {
                  const box = button.getBoundingClientRect();
                  return box.width >= 24 && box.height >= 24;
                }),
              }));
              expect(layout).toEqual({ fits: true, pageFits: true, targets: true });
            }
          }
        }
        await dialog.getByRole('button', { name: 'Check again' }).press('Enter');
      }
      await status.filter({ hasText: 'Removed the prepared copy.' }).waitFor();
      await dialog.getByRole('button', { name: /^Download / }).waitFor();
      expect(await dialog.getByRole('button', { name: 'Remove offline copies' }).count()).toBe(0);
      expect(await status.textContent()).not.toContain('Ready offline');
      expect(await page.evaluate((base) => (window as unknown as RemovalFixture).readOfflineCopy(base), base)).toBeUndefined();
      expect(await page.evaluate(async () => (await navigator.locks.query()).pending?.map((l) => l.name))).not.toContain(lock);
      await page.keyboard.press('Escape');
      expect(await dialog.count()).toBe(0);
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
