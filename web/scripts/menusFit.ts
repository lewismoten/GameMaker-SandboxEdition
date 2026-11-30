// Do the header's menus fit a short screen? Opens the ⋯ More menu on touch phones (landscape 844x390, 667x375 and
// 568x320, which fail; portrait 320x568 and 390x844) and the ⚙ gear menu in short desktop windows (1440x400,
// 1440x300), light and dark, and fails a case when the menu ends outside the viewport, the page grew to hold it, or
// an item cannot be reached inside it (menusFitMeasure.ts). A taller header or a longer menu that
// pushes the menu's end off the screen fails here. Starts its own Vite (never 5173) through perfLib, or --url / --dist.
// Usage: npm run check:menus [-- --theme light|dark] [--port 5197] [--out dir] [--url u | --dist d]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from 'playwright-core';
import { arg, launch, target } from './perfLib';
import { forceTheme } from './forceTheme';
import { measureMenu } from './menusFitMeasure';

interface MenuCase {
  size: string;
  width: number;
  height: number;
  touch: boolean;
  /** Opens the menu; returns the selector of the open menu. */
  open: (page: Page) => Promise<string>;
}

async function more(page: Page): Promise<string> {
  await page.locator('.topbar-more > summary').click({ timeout: 8000 });
  return '.topbar-more[open] .topbar-menu';
}
async function gear(page: Page): Promise<string> {
  await page.locator('.topbar-settings .topbar-gear').click({ timeout: 8000 });
  return '#settings-menu:not([hidden])';
}

const cases: MenuCase[] = [
  ...(
    [
      [844, 390],
      [667, 375],
      [568, 320],
      [320, 568],
      [390, 844],
    ] as const
  ).map(([width, height]) => ({ size: `${width}x${height}`, width, height, touch: true, open: more })),
  ...(
    [
      [1440, 400],
      [1440, 300],
    ] as const
  ).map(([width, height]) => ({ size: `${width}x${height}`, width, height, touch: false, open: gear })),
];
const themes = (['light', 'dark'] as const).filter((t) => !arg('theme') || arg('theme') === t);
if (!themes.length) throw new Error('Unknown --theme; no menu cases would run.');
const out = arg('out') ? resolve(arg('out') as string) : undefined;
if (out) mkdirSync(out, { recursive: true });

const srv = await target(5197);
let failures = 0;
try {
  const browser = await launch();
  try {
    for (const theme of themes)
      for (const c of cases) {
        const ctx = await browser.newContext({
          viewport: { width: c.width, height: c.height },
          hasTouch: c.touch,
          isMobile: c.touch,
          deviceScaleFactor: 1,
          colorScheme: theme,
        });
        await forceTheme(ctx, theme);
        await ctx.addInitScript(() => localStorage.setItem('gm-ui', 'modern'));
        const page = await ctx.newPage();
        const name = `${c.touch ? 'more' : 'gear'} ${c.size} ${theme}`;
        try {
          await page.goto(srv.base + '/#/');
          if (await page.getByText('Too retro').isVisible()) await page.getByText('Too retro').click({ timeout: 8000 });
          await page.waitForSelector('.topbar', { timeout: 15000 });
          await page.waitForTimeout(1500);
          const selector = await c.open(page);
          await page.waitForTimeout(300);
          const problems = await measureMenu(page, selector);
          if (out) await page.screenshot({ path: `${out}/${name.replaceAll(' ', '-')}.png` });
          if (problems.length) failures++;
          console.log(`${problems.length ? 'FAIL' : 'PASS'} ${name}${problems.length ? ': ' + problems.join('; ') : ''}`);
        } catch (e) {
          failures++;
          console.log(`FAIL ${name}: ${(e as Error).message.split('\n')[0]}`);
        } finally {
          await ctx.close();
        }
      }
  } finally {
    await browser.close();
  }
} finally {
  srv.stop();
}
console.log(`${failures} failing case(s) of ${cases.length * themes.length}.`);
process.exit(failures ? 1 : 0);
