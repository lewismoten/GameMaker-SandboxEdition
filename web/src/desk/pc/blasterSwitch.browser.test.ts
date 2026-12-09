// Sound-card notes close and hand focus to the visible switch across the desk breakpoint.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it.each(['light', 'dark'] as const)('dismisses outgoing sound-card notes across 960px in %s mode', async (theme) => {
  const bundle = await build({
    stdin: {
      contents: `import { blasterSwitch } from './src/desk/pc/blasterSwitch';
        import { speakers } from './src/desk/pc/speakers';
        import { setSoundBlaster } from './src/retro/computer/soundBlaster';
        setSoundBlaster(true);
        document.querySelector('main').append(speakers().right, blasterSwitch(undefined, true));`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    outfile: 'blaster-switch.js',
    define: { 'import.meta.env.DEV': 'false', 'import.meta.url': 'document.baseURI' },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' });
    await page.setContent('<main></main>');
    await page.addStyleTag({ content: bundle.outputFiles[1].text });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const mobile = page.locator('.sb-mobile-switch');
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
    await browser.close();
  }
});
