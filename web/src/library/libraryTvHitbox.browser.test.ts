// Exercise the Guide spine where the transparent part of the Library TV overlaps it.
import { assertTheme } from '../../scripts/forceTheme';
import { editorBrowser } from '../../test/editorBrowser';
import { expect, it } from 'vitest';

it.each(['light', 'dark'] as const)('keeps the Guide and painted TV independently clickable and keyboard reachable (%s)', async (theme) => {
  const { page, close } = await editorBrowser(undefined, { viewport: { width: 1440, height: 900 }, siteTheme: theme });
  try {
    await page.addStyleTag({ path: 'src/library/library.css' });
    await page.addStyleTag({ path: 'src/library/libraryRoom.css' });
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
    await assertTheme(page, theme);
    expect(await page.locator('.lib-tag').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain(
      theme === 'light' ? 'rgb(241, 217, 138)' : 'rgb(217, 191, 108)',
    );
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
    await page.locator('.lib-spine-btn').focus();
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
