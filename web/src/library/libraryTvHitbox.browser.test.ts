// Exercise the Guide spine where the transparent part of the Library TV overlaps it.
import { join } from 'node:path';
import { assertTheme } from '../../scripts/forceTheme';
import { pixelAt } from '../../scripts/renderedTheme';
import { editorBrowser } from '../../test/editorBrowser';
import { expect, it, vi } from 'vitest';

// Every case starts a fresh Vite server and Chromium browser, which can pass 5 s on a busy host.
vi.setConfig({ testTimeout: 30_000 });

// The label's gradient ends (--brass-hi to --brass in library.css), top to bottom.
const BRASS = {
  light: [
    [241, 217, 138],
    [201, 162, 74],
  ],
  dark: [
    [217, 191, 108],
    [168, 131, 47],
  ],
};

it.each(['light', 'dark'] as const)('keeps the Guide and painted TV independently clickable and keyboard reachable (%s)', async (theme) => {
  const { page, close } = await editorBrowser(undefined, {
    viewport: { width: 1440, height: 900 },
    colorScheme: theme === 'light' ? 'dark' : 'light',
    siteTheme: theme,
  });
  try {
    await page.addStyleTag({ path: join(import.meta.dirname, 'library.css') });
    await page.addStyleTag({ path: join(import.meta.dirname, 'libraryRoom.css') });
    // Desktop bounds recorded by the focus-order sweep at 1440 × 900.
    await page.locator('main').evaluate((main) => {
      main.classList.add('library');
      main.innerHTML = `
      <a class="lib-spine-btn" href="#/programmers-guide"
         style="position:absolute;left:476px;top:358px;width:24px;height:49px">Guide</a>
      <button class="lib-obj lib-o-tv" style="left:317px;top:341px;width:182px;height:279px"
              aria-label="TV" onclick="location.hash='/library?open=tv'">
        <svg viewBox="0 0 182 279" width="182" height="279" aria-hidden="true">
          <rect x="10" y="10" width="110" height="70" fill="black" />
        </svg>
        <span class="lib-tag">TV</span>
      </button>`;
    });
    // The explicit choice itself, not System resolving to the same colors (the OS says the opposite).
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    await assertTheme(page, theme);
    // Two painted points down the label's left padding (clear of the text and the 1px border).
    const tag = (await page.locator('.lib-tag').boundingBox())!;
    const [hi, lo] = BRASS[theme];
    for (const y of [tag.y + 3, tag.y + tag.height - 4]) {
      const at = (y + 0.5 - tag.y - 1) / (tag.height - 2);
      const want = hi.map((v, i) => v + (lo[i] - v) * at);
      const got = await pixelAt(page, tag.x + 3, y);
      expect(Math.max(...got.map((v, i) => Math.abs(v - want[i]))), `label ${got.join(',')} at ${at.toFixed(2)}`).toBeLessThanOrEqual(10);
    }
    const spine = await page.locator('.lib-spine-btn').boundingBox();
    expect(spine).toBeTruthy();
    // Sample the whole overlap, including the left edge that originally opened the TV.
    for (const dx of [2, spine!.width / 2, spine!.width - 2]) {
      for (const dy of [2, spine!.height / 2, spine!.height - 2]) {
        await page.mouse.click(spine!.x + dx, spine!.y + dy);
        expect(await page.evaluate(() => location.hash)).toBe('#/programmers-guide');
        await page.evaluate(() => {
          location.hash = '/library';
        });
      }
    }
    await page.mouse.click(spine!.x + 2, spine!.y + spine!.height / 2);
    expect(await page.evaluate(() => location.hash)).toBe('#/programmers-guide');
    await page.locator('.lib-o-tv rect').click();
    expect(await page.evaluate(() => location.hash)).toBe('#/library?open=tv');
    await page.evaluate(() => {
      location.hash = '/library';
    });
    await page.locator('.lib-o-tv .lib-tag').click();
    expect(await page.evaluate(() => location.hash)).toBe('#/library?open=tv');
    // pointer-events must not remove the TV from the native keyboard sequence.
    // Start a fresh keyboard sequence and Tab to the Guide, so a link that drops out of the order fails here
    // (the click on the empty corner moves Chromium's focus starting point back before the link).
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      location.hash = '/library';
    });
    await page.mouse.click(2, 2);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.locator('.lib-spine-btn').evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => location.hash)).toBe('#/programmers-guide');
    await page.keyboard.press('Tab');
    expect(await page.locator('.lib-o-tv').evaluate((el) => el === document.activeElement)).toBe(true);
    for (const key of ['Enter', 'Space']) {
      await page.evaluate(() => {
        location.hash = '/library';
      });
      await page.keyboard.press(key);
      expect(await page.evaluate(() => location.hash)).toBe('#/library?open=tv');
    }
  } finally {
    await close();
  }
});
