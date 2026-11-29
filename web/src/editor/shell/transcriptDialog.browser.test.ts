// The earned diploma's Honors grid fits a phone: no certificate or Save picture button past the dialog's edge.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

it('keeps the earned diploma and the six honors inside the Honors dialog at 390px, light and dark', async () => {
  const fixture = await editorBrowser();
  const { page } = fixture;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate("import('/src/editor/shell/editor.css')");
    // Every graduation and the diploma finished, every course an A (the Perfect 4.0, the longest caption).
    await page.evaluate(`Promise.all([import('/src/project/ceremonies.ts'), import('/src/achievements/store.ts')]).then(async ([c, s]) => {
      const grades = {};
      for (const g of c.CEREMONIES) for (const id of c.stageGames(g)) grades[id] = 'A';
      localStorage.setItem('gm-course-grades', JSON.stringify(grades));
      await s.loadAchievements();
      for (const g of [...c.CEREMONIES, c.DIPLOMA]) await s.remember('finished', g.id);
      await s.achievementsWritten();
    })`);
    await page.evaluate("import('/src/editor/shell/transcriptDialog.ts').then(m => m.showTranscript('honors'))");
    await page.locator('.cert-grid.with-diploma .cert-canvas').first().waitFor();
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      const fit = await page.evaluate(() => {
        const grid = document.querySelector<HTMLElement>('.cert-grid.with-diploma')!;
        // each picture and button stays inside its own certificate's cell, so none covers a neighbor
        const outside = [...grid.querySelectorAll<HTMLElement>('.cert-canvas, figcaption button')].filter((el) => {
          const r = el.getBoundingClientRect();
          const cell = el.closest('figure')!.getBoundingClientRect();
          return r.left < cell.left - 0.5 || r.right > cell.right + 0.5;
        }).length;
        return {
          overflow: grid.scrollWidth - grid.clientWidth,
          outside,
          page: document.documentElement.scrollWidth,
          buttons: grid.querySelectorAll('figcaption button').length,
        };
      });
      expect(fit.buttons, theme).toBe(7);
      expect(fit, theme).toMatchObject({ overflow: 0, outside: 0, page: 390 });
    }
  } finally {
    await fixture.close();
  }
}, 60_000);
