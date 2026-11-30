// The header's controls clear a phone's safe-area insets: the real shell and edition CSS on a header shaped like
// main.ts's, under Chromium's inset emulation. The bar's pre-fix plain padding must fail, so the check can see it.
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { launch } from './perfLib';
import { measureInsets, setInsets, type Insets } from './headerInsetsMeasure';

const css = ['../src/editor/shell/editor.css', '../src/edition.css'].map((p) => resolve(__dirname, p));
const header = `
  <header class="topbar">
    <a href="#/"><span class="brand-title">GAME-MAKER<small class="edition">Sandbox Edition</small></span></a>
    <span></span>
    <span class="spacer"></span>
    <nav class="topbar-nav"><a class="nav-link" href="#/">Games</a><a class="nav-link hide-tiny" href="#/help">Guide</a></nav>
    <details class="topbar-more"><summary aria-label="More">⋯</summary><div class="topbar-menu"><a href="#/cast">Cast</a></div></details>
  </header>`;

const phones: { size: [number, number]; insets: Insets }[] = [
  { size: [390, 844], insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { size: [844, 390], insets: { top: 0, right: 47, bottom: 21, left: 47 } },
];

it('keeps every header control out of the notch and rounded corners, portrait and landscape', async () => {
  const browser = await launch();
  try {
    for (const { size, insets } of phones) {
      const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
      await setInsets(page, insets);
      await page.setContent(`<!doctype html><body style="margin:0">${header}</body>`);
      for (const path of css) await page.addStyleTag({ path });
      expect(await measureInsets(page, '.topbar'), `${size.join('x')}`).toEqual([]);
      // the bar's padding before the fix: a media query's plain padding put the controls under the insets again
      await page.addStyleTag({ content: '.topbar { padding: 6px 8px }' });
      expect((await measureInsets(page, '.topbar')).length, `${size.join('x')} with plain padding`).toBeGreaterThan(0);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 30_000);

it('says so when no insets are set rather than passing', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent(`<!doctype html><body>${header}</body>`);
    expect(await measureInsets(page, '.topbar')).toContain('no safe-area insets are set, so nothing was measured');
  } finally {
    await browser.close();
  }
}, 30_000);
