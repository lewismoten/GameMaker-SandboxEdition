// A slow shelf read must leave a newer collection selection's controls alone.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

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
    await page.evaluate('window.finishOldRead(); window.firstRender');
    expect(await controls()).toEqual(before);
  } finally {
    await close();
  }
});
