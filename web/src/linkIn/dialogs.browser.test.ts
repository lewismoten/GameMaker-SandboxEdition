// Check the link-in consent dialogs and their keyboard choices in Chromium.
import { readFileSync } from 'node:fs';
import { axeOn } from '../../scripts/dialogsFitAxe';
import { build } from 'esbuild';
import { chromium, type Page } from 'playwright-core';
import { expect, it } from 'vitest';

const test = it.extend<{ page: Page }>({
  page: async ({ task: _task }, use) => {
    const bundle = await build({
      entryPoints: ['src/linkIn/dialogs.ts'],
      outfile: 'dialogs.js',
      bundle: true,
      write: false,
      globalName: 'dialogs',
      format: 'iife',
    });
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      for (const file of bundle.outputFiles) {
        if (file.path.endsWith('.css')) await page.addStyleTag({ content: file.text });
        else await page.addScriptTag({ content: file.text });
      }
      await use(page);
    } finally {
      await browser.close();
    }
  },
});

test('wraps the requesting hostname at phone and desktop widths in both color schemes', async ({ page }) => {
  const host = 'a'.repeat(60) + '.example.org';
  await page.addScriptTag({ content: `void dialogs.askToFetch(${JSON.stringify(host)})` });
  const dialog = page.getByRole('dialog', { name: 'Download a game from another site?' });
  expect(await dialog.locator('strong').innerText()).toBe(host);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 640 });
      const [scrollWidth, clientWidth] = await dialog.evaluate((el) => [el.scrollWidth, el.clientWidth]);
      expect(scrollWidth, `${width}px in ${colorScheme}`).toBe(clientWidth);
    }
  }
});

test('offers the named copy first and returns the chosen edit action', async ({ page }) => {
  const info = {
    from: 'example.org',
    via: 'link',
    name: 'Game',
    files: 2,
    bytes: 4096,
    mode: 'edit',
    target: 'web',
    keptAs: 'Game (from example.org)',
    existingName: 'My edited game',
  };
  const ask = () => page.addScriptTag({ content: `window.choice = dialogs.askToOpen(${JSON.stringify(info)})` });
  await ask();
  const dialog = page.getByRole('dialog');
  expect(await dialog.innerText()).toContain('You already have a copy named “My edited game”');
  const open = dialog.getByRole('button', { name: 'Open my copy' });
  expect(await open.evaluate((el) => el === document.activeElement)).toBe(true);
  const axe = readFileSync('../node_modules/axe-core/axe.min.js', 'utf8');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [375, 390, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      expect(await dialog.evaluate((el) => el.scrollWidth === el.clientWidth && el.scrollHeight === el.clientHeight)).toBe(true);
      expect(await axeOn(page, axe)).toEqual([]);
    }
  }
  await page.keyboard.press('Enter');
  expect(await page.evaluate('window.choice')).toBe('existing');
  await ask();
  await dialog.getByRole('button', { name: 'Make another copy' }).click();
  expect(await page.evaluate('window.choice')).toBe('open');
  await ask();
  await page.keyboard.press('Escape');
  expect(await page.evaluate('window.choice')).toBe('cancel');
});
