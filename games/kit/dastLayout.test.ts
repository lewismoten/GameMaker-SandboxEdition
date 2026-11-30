// Measure a populated game report at the narrowest phone width.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { expect, it, vi } from 'vitest';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { encodeGif } from '@lewismoten/gamemaker-sandbox-engine/formats/gif';

vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  return {
    ...fs,
    existsSync: (path: string) => path.endsWith(sep + join('fixture', 'disk')) || path.endsWith(sep + join('fixture', 'about.json')) || fs.existsSync(path),
  };
});
vi.mock('@lewismoten/gamemaker-sandbox-tools/kit/gameSim', () => ({
  readDisk: () =>
    new Map([
      ['fixture.gam', serializeGame(newGame())],
      ['title.gif', encodeGif({ width: 160, height: 1, pixels: new Uint8Array(160), palette: new Uint8Array(768) })],
    ]),
}));

it('fits the gallery and its images inside the available width at 320px', async () => {
  const argv = process.argv;
  const out = mkdtempSync(join(tmpdir(), 'dast-layout-'));
  const browser = await chromium.launch();
  try {
    process.argv = ['node', 'dast.ts', 'fixture', '--out', out];
    await import('./dast');
    const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
    await page.goto(pathToFileURL(join(out, 'fixture/index.html')).href);
    const image = page.locator('.g figure img');
    await page.goto(pathToFileURL(join(out, 'index.html')).href);
    expect(await page.locator('table tr').count()).toBeGreaterThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.goto(pathToFileURL(join(out, 'fixture/index.html')).href);
    expect(await image.count()).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    expect(await image.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(
      await page.locator('body').evaluate((el) => el.getBoundingClientRect().right),
    );
  } finally {
    process.argv = argv;
    await browser.close();
    rmSync(out, { recursive: true });
  }
});
