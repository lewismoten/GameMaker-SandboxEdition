// A phone shows one transient toast. Losing both downloads during New game must leave both reasons readable.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

it('keeps both missing downloads readable after opening the new game', async () => {
  const { page, close } = await editorBrowser(undefined, { viewport: { width: 390, height: 812 } });
  try {
    await page.route('**/games/index.json', (route) => route.abort());
    await page.route('**/opening/madewith.fli', (route) => route.abort());
    await page.evaluate(`(async () => {
      const { newGame } = await import('/src/editor/shell/homeImport.ts');
      void newGame({ openProject(id) { location.hash = '#/p/' + id; } });
    })()`);
    await page.clock.install();
    await page.getByRole('button', { name: /Ready to play/ }).click();
    await page.waitForURL('**/#/p/*');
    const error = page.locator('.toast.error');
    await page.clock.fastForward(31_000);
    expect(await error.count()).toBe(1);
    const message = await error.locator('[aria-hidden="true"]').innerText();
    expect(message).toContain('created without a first level');
    expect(message).toContain('Add it later from the start scene');
    await error.getByRole('button', { name: 'Dismiss' }).press('Enter');
    expect(await error.count()).toBe(0);
  } finally {
    await close();
  }
}, 30_000);
