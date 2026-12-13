// The open game's name in the web header stays on one line at tablet and desktop widths: wrapping it
// made the bar about 25px taller from 725px, and where only "· …" would show it is hidden instead.
import { expect, it } from 'vitest';
import { editorBrowser } from '../test/editorBrowser';

it('keeps a long game name from wrapping the header', async () => {
  const fixture = await editorBrowser();
  const { page } = fixture;
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(new URL('/index.html#/library', page.url()).href);
    await page.locator('.topbar').waitFor();
    for (const width of [768, 790, 820, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const m = await page.evaluate(() => {
        const bar = document.querySelector('.topbar') as HTMLElement;
        const slot = bar.children[1] as HTMLElement;
        slot.textContent = ' · A Game With Quite a Long Name for a Header';
        const box = slot.getBoundingClientRect();
        return {
          bar: bar.getBoundingClientRect().height,
          slotH: box.height,
          shown: getComputedStyle(slot).display !== 'none',
          sideways: document.documentElement.scrollWidth - innerWidth,
        };
      });
      expect(m.bar, `header height at ${width}px`).toBeLessThanOrEqual(56);
      expect(m.sideways, `sideways scroll at ${width}px`).toBeLessThanOrEqual(0);
      expect(m.shown, `name shown at ${width}px`).toBe(width >= 790);
      if (m.shown) expect(m.slotH, `name on one line at ${width}px`).toBeLessThan(28);
    }
  } finally {
    await fixture.close();
  }
}, 30_000);
