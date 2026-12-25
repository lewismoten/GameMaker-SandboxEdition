// A slow shelf read must leave a newer collection selection's controls alone.
import { expect, it, vi } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

// Each case starts a fresh Vite server and Chromium before exercising the held shelf read.
vi.setConfig({ testTimeout: 30_000 });

it('updates the selected collection while its shelf read is pending and ignores it after switching back', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { renderHome } = await import('/src/editor/shell/home.ts');
      history.replaceState(null, '', '#/?tab=starter');
      await renderHome(document.querySelector('#host'), { openProject() {} });
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      window.readStarted = new Promise(started => {
        browserShelf.all = () => {
          browserShelf.all = async () => [];
          started();
          return new Promise(resolve => { window.finishHeldRead = () => resolve([{ id: 'old', name: 'Old game' }]); });
        };
      });
    })()`);

    expect(await page.getByRole('button', { name: 'Transcript', exact: true }).isVisible()).toBe(true);
    await page.locator('#lib-tab-mine').click();
    await page.evaluate('window.readStarted');
    expect(await page.locator('#lib-tab-mine').getAttribute('aria-selected')).toBe('true');
    await page.locator('.lib-drop-tile').waitFor({ state: 'visible' });
    expect(
      await page
        .locator('button')
        .filter({ hasText: /^Transcript$/ })
        .isVisible(),
    ).toBe(false);
    expect(await page.getByRole('dialog', { name: 'Transcript' }).count()).toBe(0);

    await page.evaluate('new Promise(resolve => { window.finishHeldRead(); setTimeout(resolve, 0); })');
    await page.getByRole('button', { name: 'Recently deleted…' }).waitFor({ state: 'visible' });
    expect(await page.locator('#lib-tab-mine').getAttribute('aria-selected')).toBe('true');
    await page.locator('.lib-drop-tile').waitFor({ state: 'visible' });
    expect(
      await page
        .locator('button')
        .filter({ hasText: /^Transcript$/ })
        .isVisible(),
    ).toBe(false);

    // A second pending My games read must not change Starters after switching back.
    await page.locator('#lib-tab-starter').click();
    await page.evaluate(`(async () => {
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      window.readStarted = new Promise(started => {
        browserShelf.all = () => {
          started();
          return new Promise(resolve => { window.finishHeldRead = () => resolve([{ id: 'old', name: 'Old game' }]); });
        };
      });
    })()`);
    await page.locator('#lib-tab-mine').click();
    await page.evaluate('window.readStarted');
    await page.locator('#lib-tab-starter').click();
    expect(await page.getByRole('button', { name: 'Transcript', exact: true }).isVisible()).toBe(true);
    await page.evaluate('new Promise(resolve => { window.finishHeldRead(); setTimeout(resolve, 0); })');
    expect(await page.locator('#lib-tab-starter').getAttribute('aria-selected')).toBe('true');
    expect(await page.locator('.lib-drop-tile').count()).toBe(0);
    expect(
      await page
        .locator('button')
        .filter({ hasText: /^Recently deleted…$/ })
        .isVisible(),
    ).toBe(false);
  } finally {
    await close();
  }
});

it.each(['starter', 'mine'])('keeps the latest %s controls when an older My games shelf read finishes', async (tab) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const { renderHome } = await import('/src/editor/shell/home.ts');
      history.replaceState(null, '', '#/?tab=mine');
      const pending = new Promise(started => {
        browserShelf.all = () => {
          browserShelf.all = async () => [];
          started();
          return new Promise(resolve => { window.finishOldRead = () => resolve([{ id: 'old', name: 'Old game' }]); });
        };
      });
      window.firstRender = renderHome(document.querySelector('#host'), { openProject() {} });
      await pending;
    })()`);

    await page.locator(`#lib-tab-${tab}`).click();
    // The new selection has rendered its tiles while the initial select('mine') is still pending.
    await page.getByRole('tabpanel').getByText('Loading…', { exact: true }).waitFor({ state: 'detached' });
    const controls = () =>
      page.evaluate(() => {
        const hidden = (selector: string) => document.querySelector<HTMLElement>(selector)!.hidden;
        const button = (name: string) => [...document.querySelectorAll('#library button')].find((el) => el.textContent === name) as HTMLButtonElement;
        return {
          selected: document.querySelector('[role=tab][aria-selected=true]')?.id,
          questions: !hidden('.lib-hdi'),
          transcript: !button('Transcript').hidden,
          completion: !hidden('.lib-done'),
          level: !hidden('.lib-level'),
          recent: !button('Recently deleted…').hidden,
        };
      });
    const before = await controls();
    const starter = tab === 'starter';
    expect(before).toEqual({ selected: `lib-tab-${tab}`, questions: starter, transcript: starter, completion: starter, level: starter, recent: false });
    await page.evaluate('new Promise(resolve => { window.finishOldRead(); setTimeout(resolve, 0); })');
    expect(await controls()).toEqual(before);
  } finally {
    await close();
  }
});
