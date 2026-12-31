// A phone shows one transient toast. Losing both downloads during New game must leave both reasons readable,
// with Dismiss on screen even under a long unbroken title (the styled fixture loads editor.css).
import { expect, it } from 'vitest';
import { assertTheme } from '../../../scripts/forceTheme';
import { editorBrowser } from '../../../test/editorBrowser';

it('keeps both missing downloads readable and dismissable after opening the new game', async () => {
  const { page, close } = await editorBrowser(undefined, { viewport: { width: 320, height: 568 }, siteTheme: 'dark' });
  try {
    await assertTheme(page, 'dark');
    await page.route('**/games/index.json', (route) => route.abort());
    await page.route('**/opening/madewith.fli', (route) => route.abort());
    await page.evaluate(`(async () => {
      const { newGame } = await import('/src/editor/shell/homeImport.ts');
      void newGame({ openProject(id) { location.hash = '#/p/' + id; } });
    })()`);
    await page.clock.install();
    await page.getByRole('textbox', { name: /Title/ }).fill('W'.repeat(64));
    await page.getByRole('button', { name: /Ready to play/ }).click();
    await page.waitForURL('**/#/p/*');
    const error = page.locator('.toast.error');
    await page.clock.fastForward(31_000);
    expect(await error.count()).toBe(1);
    const message = await error.locator('[aria-hidden="true"]').innerText();
    expect(message).toContain('created without a first level');
    expect(message).toContain('Add it later from the start scene');
    const dismiss = error.getByRole('button', { name: 'Dismiss' });
    const box = (await dismiss.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(box.y + box.height).toBeLessThanOrEqual(568);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    expect(await error.count()).toBe(0);
  } finally {
    await close();
  }
}, 30_000);
