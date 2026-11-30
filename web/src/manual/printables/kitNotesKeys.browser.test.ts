// The build notes' Save link behaves like a button: Space activates on release, once per press.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('saves once on Space release for both a held key and a tap', async () => {
  const script = await build({
    entryPoints: ['src/manual/printables/kitNotes.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'kitNotes',
    loader: { '.css': 'empty' },
    plugins: [
      { name: 'unused-pictures', setup: (b) => b.onResolve({ filter: /.*/ }, (args) => (args.kind === 'dynamic-import' ? { external: true } : undefined)) },
    ],
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('https://kit.invalid/README.md', (route) => route.fulfill({ body: '# Kit\n\nBuild it.\n', contentType: 'text/plain' }));
    await page.addScriptTag({ content: script.outputFiles[0].text });
    await page.addScriptTag({
      content: `
      kitNotes.openKitNotes({ title: 'Kit', previews: [] }, 'https://kit.invalid/README.md');
      let clicks = 0;
      document.querySelector('.kn-save').addEventListener('click', e => { e.preventDefault(); clicks++; });
    `,
    });
    const save = page.getByRole('button', { name: 'Save as web page' });
    await page.waitForFunction(() => !!document.querySelector('.kn-save[download]'));
    await save.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.down('Space');
    expect(await page.evaluate('clicks')).toBe(0);
    await page.keyboard.up('Space');
    expect(await page.evaluate('clicks')).toBe(1);
    await page.keyboard.press('Space');
    expect(await page.evaluate('clicks')).toBe(2);
    // Space must suppress scrolling even when saving is temporarily disabled.
    await save.evaluate((el) => el.setAttribute('aria-disabled', 'true'));
    expect(await save.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })))).toBe(false);
    await page.keyboard.press('Space');
    expect(await page.evaluate('clicks')).toBe(2);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.locator('dialog.kn').waitFor({ state: 'detached' });
    expect(await page.locator('dialog.kn').count()).toBe(0);
  } finally {
    await browser.close();
  }
});
