// Exercise the published registration and dialog against a real worker and no HTTP cache.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { siteWorkerSource } from '../src/siteWorker';

it('keeps a verified download retryable until the site worker activates and serves an offline reload', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { registerServiceWorker } from './src/offline';
        import { offlineStatus } from './src/offline/offlineCopy';
        import { openOfflineDialog } from './src/offline/offlineDialog';
        window.offlineStatus = offlineStatus;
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
  const files = new Map([
    ['index.html', html],
    ['app.js', outputFiles[0].text],
  ]);
  const inventory = JSON.stringify({
    version: 'one',
    shell: [],
    files: [...files].map(([path, body]) => ({
      path,
      tier: 'core',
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
    serveWorker = true;
    await retry.click();
    expect(await dialog.locator('.modal-close').evaluate((el) => el === document.activeElement)).toBe(true);
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.installing?.state)).toBe('installing');
    expect(await status.textContent()).not.toContain('Ready offline');
    releaseInstall();
    await status.filter({ hasText: 'Ready offline' }).waitFor();
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state)).toBe('activated');
    await context.setOffline(true);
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
}, 30000);
