// Check keyboard dismissal and focus return in the phone header.
import { expect, it } from 'vitest';
import { editorBrowser } from '../test/editorBrowser';

it('dismisses More with Escape and when Tab leaves the menu', async () => {
  const fixture = await editorBrowser();
  const { page } = fixture;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(new URL('/index.html#/library', page.url()).href);
    const menu = page.locator('.topbar-more');
    const summary = menu.locator('summary');
    await summary.press('Enter');
    await page.keyboard.press('Tab');
    expect(await menu.locator('a:focus').count()).toBe(1);
    await page.keyboard.press('Escape');
    expect(await menu.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    expect(await summary.evaluate((el) => el === document.activeElement)).toBe(true);

    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    expect(await menu.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    expect(await summary.evaluate((el) => el === document.activeElement)).toBe(true);

    await page.keyboard.press('Enter');
    const items = menu.locator('a:visible, button:visible');
    for (const item of await items.all()) {
      await page.keyboard.press('Tab');
      expect(await item.evaluate((el) => el === document.activeElement)).toBe(true);
    }
    await page.keyboard.press('Tab');
    expect(await menu.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    expect(await menu.locator(':focus').count()).toBe(0);
  } finally {
    await fixture.close();
  }
}, 30_000);
