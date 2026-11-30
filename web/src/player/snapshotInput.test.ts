// A screenshot shortcut must preserve the release of a movement key held in the game.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('releases Right after Right down, F12, Right up and Escape without moving focus', async () => {
  const bundle = await build({
    stdin: {
      contents: `import { snapshotButton } from './src/player/snapshot';
        import { Keyboard } from '@lewismoten/gamemaker-sandbox-engine/input/keyboard';
        import { Screen } from '@lewismoten/gamemaker-sandbox-engine/gfx/screen';
        const canvas = document.querySelector('canvas');
        export const keyboard = new Keyboard();
        keyboard.attach(window);
        snapshotButton(document.querySelector('aside'), new Screen(canvas), 'test', canvas);
        canvas.focus();`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    globalName: 'fixture',
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/', (route) => route.fulfill({ contentType: 'text/html', body: '<canvas tabindex="0"></canvas><aside></aside>' }));
    await page.goto('http://localhost/');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.keyboard.down('ArrowRight');
    expect(await page.evaluate('fixture.keyboard.down.has(77)')).toBe(true);
    const saved = page.waitForEvent('download');
    await page.keyboard.press('F12');
    const keptFocus = await page.locator('canvas:focus').count();
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Escape');
    expect(await page.locator('canvas:focus').count()).toBe(1);
    expect(await page.evaluate('[...fixture.keyboard.down]')).toEqual([]);
    expect(await page.evaluate('fixture.keyboard.events')).toContain(77 | 0x80);
    expect(keptFocus).toBe(1);
    expect((await saved).suggestedFilename()).toMatch(/^test-screen-\d{8}-\d{6}\.png$/);
  } finally {
    await browser.close();
  }
});
