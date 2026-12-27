// The printable guide stays readable on white paper with either app theme.
import { readFileSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';
import { aroundAll, expect, it } from 'vitest';

let browser: Browser;
aroundAll(async (runSuite) => {
  browser = await chromium.launch();
  try {
    await runSuite();
  } finally {
    await browser.close();
  }
});

const styles = ['../editor/shell/editor.css', './programmersGuide.css'].map((path) => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');

it.each(['light', 'dark'])('prints readable text, links and labels from the %s theme', async (theme) => {
  const page = await browser.newPage();
  try {
    await page.setContent(`<!doctype html><html data-theme="${theme}"><body><main class="pg-page">
      <p class="pg-kicker">Chapter 6</p><h1>Monsters</h1>
      <p>Background blocks and <a class="pg-cite" href="#source">source lines</a>.</p>
      <p class="pg-credit">Source and author credit.</p>
      <table><tr><th>Field</th><td>Wall checks</td></tr></table>
      <span class="pg-mark pg-verify">not yet checked in DOSBox</span>
    </main></body></html>`);
    await page.addStyleTag({ content: styles });
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => ({
      background: getComputedStyle(document.querySelector('main')!).backgroundColor,
      colors: [...document.querySelectorAll('h1, p, a, th, td, .pg-mark')].map((el) => getComputedStyle(el).color),
    }));
    expect(printed.background).toBe('rgb(255, 255, 255)');
    for (const color of printed.colors) {
      const [r, g, b] = color
        .match(/[\d.]+/g)!
        .map(Number)
        .map((v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      expect(1.05 / (luminance + 0.05), `${color} on white paper`).toBeGreaterThanOrEqual(4.5);
    }
  } finally {
    await page.close();
  }
});
