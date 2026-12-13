// Sound-card notes close and hand focus to the visible switch across the desk breakpoint.
import { assertTheme } from '../../../scripts/forceTheme';
import { editorBrowser } from '../../../test/editorBrowser';
import { expect, it } from 'vitest';

it.each(['light', 'dark'] as const)('dismisses outgoing sound-card notes across 960px in %s mode', async (theme) => {
  const { page, close } = await editorBrowser(undefined, {
    viewport: { width: 390, height: 900 },
    colorScheme: theme === 'light' ? 'dark' : 'light',
    siteTheme: theme,
    reducedMotion: 'reduce',
  });
  try {
    await page.evaluate(`(async () => {
      const { blasterSwitch } = await import('/src/desk/pc/blasterSwitch.ts');
      const { speakers } = await import('/src/desk/pc/speakers.ts');
      const { setSoundBlaster } = await import('/src/retro/computer/soundBlaster.ts');
      setSoundBlaster(true);
      document.querySelector('main').append(speakers().right, blasterSwitch(undefined, true));
    })()`);
    await assertTheme(page, theme);
    const mobile = page.locator('.sb-mobile-switch');
    expect(await mobile.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(theme === 'light' ? 'rgb(233, 236, 242)' : 'rgb(27, 30, 40)');
    const desktop = page.locator('.sb-switch:not(.sb-mobile-switch)');
    const visibleNotes = page.locator('.sb-note:visible');

    await mobile.press('Enter');
    await page.keyboard.press('Tab');
    expect(await visibleNotes.count()).toBe(1);
    expect(await visibleNotes.textContent()).toContain('Sound Boaster off:');
    expect(await page.locator('.sb-note-close').evaluate((el) => el === document.activeElement)).toBe(true);

    // 960px still uses the phone layout: keep the focused note open.
    await page.setViewportSize({ width: 960, height: 900 });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await visibleNotes.count()).toBe(1);
    await page.setViewportSize({ width: 961, height: 900 });
    await expect.poll(() => desktop.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await visibleNotes.count()).toBe(0);
    expect(await page.locator('.sb-note-mobile').getAttribute('hidden')).not.toBeNull();

    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    expect(await visibleNotes.count()).toBe(1);
    expect(await visibleNotes.textContent()).toContain('Sound Boaster on:');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await visibleNotes.count()).toBe(1);

    // Crossing back must dismiss the desktop note too, without changing the card.
    await page.setViewportSize({ width: 960, height: 900 });
    await expect.poll(() => mobile.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await visibleNotes.count()).toBe(0);
    expect(await mobile.getAttribute('aria-checked')).toBe('true');
    await page.keyboard.press('Enter');
    expect(await visibleNotes.count()).toBe(1);
    expect(await visibleNotes.textContent()).toContain('Sound Boaster off:');
  } finally {
    await close();
  }
});
