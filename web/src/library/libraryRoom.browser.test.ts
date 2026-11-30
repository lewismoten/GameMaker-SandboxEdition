// Shelf capacity must follow the available height so every spine has a full 24 px hit area.
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('fits spines and the More button on short shelves, and restores both rows after resizing', async () => {
  const script = await build({
    entryPoints: ['src/library/libraryRoom.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'libraryRoom',
    loader: { '.css': 'empty' },
    plugins: [
      { name: 'unused-dialogs', setup: (b) => b.onResolve({ filter: /.*/ }, (args) => (args.kind === 'dynamic-import' ? { external: true } : undefined)) },
    ],
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 400 } });
    await page.addStyleTag({ content: readFileSync(new URL('../editor/shell/editor.css', import.meta.url), 'utf8') });
    await page.addStyleTag({ content: readFileSync(new URL('./libraryRoom.css', import.meta.url), 'utf8') });
    await page.addScriptTag({ content: script.outputFiles[0].text });
    await page.addScriptTag({
      content: `
      const room = libraryRoom.makeRoom({ go() {}, mark() {}, status: () => '' });
      document.body.append(room.el);
      function stock(count) {
        const items = Array.from({ length: count }, (_, i) => {
          const b = document.createElement('button');
          b.className = 'lib-spine-btn';
          b.textContent = String(i + 1);
          return b;
        });
        room.setShelf({ items, more: () => {
          const b = document.createElement('button');
          b.className = 'lib-spine-btn';
          b.textContent = 'More';
          return b;
        } });
      }
      stock(100);
    `,
    });
    const spines = page.locator('.lib-spine-btn');
    const capacity = async () =>
      page.locator('.lib-spines').evaluateAll((shelves) =>
        shelves.reduce((n, s) => {
          const style = getComputedStyle(s);
          const rows = s.clientHeight >= 48 + (parseFloat(style.rowGap) * s.clientHeight) / 100 ? 2 : 1;
          return n + Math.floor((s.clientWidth + 2) / 26) * rows;
        }, 0),
      );
    const hitAreas = async () =>
      spines.evaluateAll((buttons) =>
        buttons.map((b) => {
          const r = b.getBoundingClientRect();
          const shelf = b.parentElement!.getBoundingClientRect();
          return {
            width: Math.min(r.right, shelf.right) - Math.max(r.left, shelf.left),
            height: Math.min(r.bottom, shelf.bottom) - Math.max(r.top, shelf.top),
          };
        }),
      );
    const shortCapacity = await capacity();
    // Check clipping, rather than only the button's own bounding box.
    for (const area of await hitAreas()) {
      expect(area.width).toBeGreaterThanOrEqual(24);
      expect(area.height).toBeGreaterThanOrEqual(24);
    }
    expect(await spines.count()).toBe(shortCapacity);
    expect(await spines.last().textContent()).toBe('More');
    await page.addScriptTag({ content: `stock(${shortCapacity});` });
    expect(await spines.count()).toBe(shortCapacity);
    expect(await page.getByRole('button', { name: 'More', exact: true }).count()).toBe(0);
    await page.addScriptTag({ content: 'stock(100);' });
    await page.setViewportSize({ width: 1440, height: 900 });
    const tallCapacity = await capacity();
    expect(tallCapacity).toBeGreaterThan(shortCapacity);
    await page.waitForFunction((count) => document.querySelectorAll('.lib-spine-btn').length === count, tallCapacity);
    expect(await spines.last().textContent()).toBe('More');
    for (const area of await hitAreas()) expect(area.height).toBeGreaterThanOrEqual(24);
    await page.setViewportSize({ width: 900, height: 400 });
    await page.waitForFunction((count) => document.querySelectorAll('.lib-spine-btn').length === count, shortCapacity);
    for (const area of await hitAreas()) expect(area.height).toBeGreaterThanOrEqual(24);
  } finally {
    await browser.close();
  }
});
