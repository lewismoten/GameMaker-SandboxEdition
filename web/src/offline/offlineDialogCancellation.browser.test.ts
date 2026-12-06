// Keyboard Cancel must release its real Web Lock request before the dialog is dismissed.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('cancels the queued download while the dialog stays open and another tab holds the lock', async () => {
  const payload = 'saved file';
  const inventory = {
    version: 'cancel-test',
    shell: [],
    files: [{ path: 'file.txt', tier: 'core', wire: payload.length, stored: payload.length, sha256: createHash('sha256').update(payload).digest('hex') }],
  };
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { openOfflineDialog } from './src/offline/offlineDialog';
        document.querySelector('button').onclick = openOfflineDialog;
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape') document.body.dataset.escaped = 'yes';
        });`,
    },
    bundle: true,
    write: false,
    format: 'esm',
    define: { 'import.meta.env.PROD': 'true' },
    loader: { '.css': 'empty' },
    outfile: 'app.js',
  });
  let fileRequests = 0;
  const server = createServer((req, res) => {
    if (req.url === '/file.txt') fileRequests++;
    const body =
      req.url === '/app.js'
        ? outputFiles[0].text
        : req.url === '/offline.json'
          ? JSON.stringify(inventory)
          : req.url === '/file.txt'
            ? payload
            : '<!doctype html><title>Cancel fixture</title><button>Play offline</button><script type="module" src="/app.js"></script>';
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
    const lock = 'gm-offline:' + base;
    const context = await browser.newContext();
    const owner = await context.newPage();
    await owner.goto(base);
    await owner.evaluate((lock) => {
      void navigator.locks.request(lock, () => new Promise<void>(() => {}));
    }, lock);
    const held = () => owner.evaluate(async () => (await navigator.locks.query()).held?.map((entry) => entry.name));
    await expect.poll(held).toContain(lock);

    const page = await context.newPage();
    await page.goto(base);
    await page.getByRole('button', { name: 'Play offline' }).press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^Download / }).press('Enter');
    const pending = () => page.evaluate(async () => (await navigator.locks.query()).pending?.map((entry) => entry.name));
    await expect.poll(pending).toContain(lock);
    await page.keyboard.press('Tab');
    expect(await dialog.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');

    // These observations precede dismissal, whose cleanup would otherwise hide a broken Cancel.
    await expect.poll(pending).not.toContain(lock);
    expect(await dialog.evaluate((el) => (el as HTMLDialogElement).open)).toBe(true);
    expect(await held()).toContain(lock);
    expect(fileRequests).toBe(0);
    await dialog
      .getByRole('status')
      .filter({ hasText: /Stopped.*resume/ })
      .waitFor();
    expect(await dialog.locator('.modal-close').evaluate((el) => el === document.activeElement)).toBe(true);

    // Separately retain the modal's Escape propagation contract.
    await page.keyboard.press('Escape');
    expect(await dialog.count()).toBe(0);
    expect(await page.evaluate(() => document.body.dataset.escaped)).toBeUndefined();
  } finally {
    try {
      await browser.close();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
}, 30000);
