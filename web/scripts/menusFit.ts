// Do the header's menus fit a short screen? Opens the ⋯ More menu on touch phones (landscape 844x390, 667x375 and
// 568x320, which fail; portrait 320x568 and 390x844) and the ⚙ gear menu in short desktop windows (1440x400,
// 1440x300), light and dark, and fails a case when the menu ends outside the viewport, the page grew to hold it, or
// an item cannot be reached inside it (menusFitMeasure.ts). A taller header or a longer menu that
// pushes the menu's end off the screen fails here. The two phone sizes again under emulated safe-area insets (a
// notch, rounded corners, the home indicator) also fail when a header control sits under one (headerInsetsMeasure.ts). Starts its own Vite (never 5173) through perfLib, or --url / --dist.
// Usage: npm run check:menus [-- --theme light|dark] [--port 5197] [--out dir] [--url u | --dist d]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from 'playwright-core';
import { arg, launch, target } from './perfLib';
import { assertTheme, forceTheme } from './forceTheme';
import { measureMenu } from './menusFitMeasure';
import { measureInsets, setInsets, type Insets } from './headerInsetsMeasure';

interface MenuCase {
  size: string;
  width: number;
  height: number;
  touch: boolean;
  /** Opens the menu; returns the selector of the open menu. */
  open: (page: Page) => Promise<string>;
  /** Emulated safe-area insets; the header's controls must clear them too. */
  insets?: Insets;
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
  // an iPhone's insets, portrait (notch above, home indicator below) and landscape (notch and corner at the sides)
  ...(
    [
      [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
      [844, 390, { top: 0, right: 47, bottom: 21, left: 47 }],
    ] as const
  ).map(([width, height, insets]) => ({ size: `${width}x${height}+insets`, width, height, touch: true, open: more, insets })),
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
        if (c.insets) await setInsets(page, c.insets);
        const name = `${c.touch ? 'more' : 'gear'} ${c.size} ${theme}`;
        try {
          await page.goto(srv.base + '/#/');
          if (await page.getByText('Too retro').isVisible()) await page.getByText('Too retro').click({ timeout: 8000 });
          await page.waitForSelector('.topbar', { timeout: 15000 });
          await page.waitForTimeout(1500);
          await assertTheme(page, theme);
          const problems = c.insets ? await measureInsets(page, '.topbar') : [];
          const selector = await c.open(page);
          await page.waitForTimeout(300);
          problems.push(...(await measureMenu(page, selector)));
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
