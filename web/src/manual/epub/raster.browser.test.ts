// Draw a piece as a picture in Chromium while the page has styles an XML parser would choke on.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('still draws a cover when a loaded style rule holds "<" or "&"', async () => {
  const script = await build({ entryPoints: ['src/manual/epub/raster.ts'], bundle: true, write: false, format: 'iife', globalName: 'raster' });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // the desk PC's tube (crtOn.css) registers a property like this one
    await page.addStyleTag({ content: '@property --glow-a { syntax: "<number>"; inherits: true; initial-value: 0; } .x { content: "a & b ]]> c"; }' });
    await page.addScriptTag({ content: script.outputFiles[0].text });
    const size = await page.evaluate(async () => {
      const el = document.createElement('div');
      el.textContent = 'Cover';
      const r = await (window as unknown as { raster: typeof import('./raster') }).raster.rasterize(el, { width: 100, height: 50 });
      return r?.data.length ?? 0;
    });
    expect(size).toBeGreaterThan(0);
  } finally {
    await browser.close();
  }
});
