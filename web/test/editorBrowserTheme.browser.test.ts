// A themed editor fixture keeps the stored site palette after the page reloads.
import { expect, it, vi } from 'vitest';
import { assertTheme } from '../scripts/forceTheme';
import { editorBrowser, fixtureReady } from './editorBrowser';

// Every case starts a fresh Vite server and Chromium browser.
vi.setConfig({ testTimeout: 30_000 });

it.each(['light', 'dark'] as const)('keeps the stored %s theme across a reload of the bare fixture', async (theme) => {
  const { page, close } = await editorBrowser(undefined, { colorScheme: theme === 'light' ? 'dark' : 'light', siteTheme: theme });
  try {
    await assertTheme(page, theme);
    await page.reload();
    await fixtureReady(page);
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    await assertTheme(page, theme);
  } finally {
    await close();
  }
});
