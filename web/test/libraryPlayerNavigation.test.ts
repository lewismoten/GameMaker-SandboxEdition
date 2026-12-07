// Follow the Library and standalone player routes from the keyboard and pointer accessibility sweep.
import { chromium } from 'playwright-core';
import { expect, inject, it } from 'vitest';
import { assertTheme, forceTheme } from '../scripts/forceTheme';

declare const axe: typeof import('axe-core');

it.each([
  [1440, 900, 'light'],
  [1440, 900, 'dark'],
  [390, 844, 'light'],
  [390, 844, 'dark'],
] as const)(
  'opens the TV and the Programmer’s Guide independently at %i × %i (%s)',
  async (width, height, theme) => {
    const browser = await chromium.launch();
    try {
      const phone = width === 390;
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, colorScheme: theme === 'light' ? 'dark' : 'light' });
      await forceTheme(context, theme);
      const page = await context.newPage();
      await page.goto(`${inject('appBase')}/#/library`);
      await page.locator('.lib-spine-btn').first().waitFor({ state: 'attached' });
      await assertTheme(page, theme);
      await page.addScriptTag({ path: '../node_modules/axe-core/axe.min.js' });
      const violations = await page.evaluate(async () => {
        const result = await axe.run('.lib-room', { runOnly: ['target-size'] });
        return result.violations.flatMap((v) => v.nodes.map((n) => n.target));
      });
      expect(violations).toEqual([]);

      const tv = page.getByRole('button', { name: 'TV: videos and walkthroughs' });
      if (phone) await tv.tap();
      else await tv.locator('rect[fill="url(#av-glow)"]').click();
      const videos = page.getByRole('dialog', { name: 'TV: videos and walkthroughs' });
      await videos.waitFor();
      await page.keyboard.press('Escape');
      await videos.waitFor({ state: 'hidden' });

      if (phone) {
        await page.getByRole('button', { name: /The stacks: open the shelf/ }).tap();
        await page
          .getByRole('dialog')
          .getByRole('link', { name: /Programmer’s Guide/ })
          .tap();
      } else {
        const spine = page.locator('.lib-spine-btn[href="#/programmers-guide"]');
        const obscuredPoints = await spine.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const misses = [];
          for (const x of [r.left + 2, r.left + r.width / 2, r.right - 2])
            for (const y of [r.top + 2, r.top + r.height / 2, r.bottom - 2]) if (!el.contains(document.elementFromPoint(x, y))) misses.push({ x, y });
          return misses;
        });
        expect(obscuredPoints).toEqual([]);
        await spine.click();
      }
      await page.waitForURL('**/#/programmers-guide');
      await page.getByRole('heading', { name: /Programmer’s Guide/, level: 1 }).waitFor();
    } finally {
      await browser.close();
    }
  },
  60_000,
);

it('keeps arrow navigation in the First Steps speed picker until the player activates Play', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${inject('appBase')}/play.html?game=first-steps`);
    const picker = page.getByRole('combobox', { name: 'Run like a' });
    const play = page.getByRole('button', { name: /Play First Steps/ });
    await picker.waitFor();
    const focused = () => picker.evaluate((el) => el === document.activeElement);
    for (let n = 0; n < 20 && !(await focused()); n++) await page.keyboard.press('Tab');
    expect(await focused()).toBe(true);
    expect(await picker.inputValue()).toBe('today');
    for (const preset of ['486', '386', '286']) {
      await page.keyboard.press('ArrowDown');
      expect(await picker.inputValue()).toBe(preset);
      expect(await focused()).toBe(true);
      expect(await play.isVisible()).toBe(true);
    }
    await play.press('Enter');
    await page.getByRole('dialog', { name: 'Video and audio setup' }).getByRole('button', { name: 'Bypass setup' }).press('Enter');
    expect(await page.getByRole('application', { name: 'First Steps screen' }).evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await browser.close();
  }
}, 60_000);
