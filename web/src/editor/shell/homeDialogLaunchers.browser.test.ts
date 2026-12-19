// Hold Enter across the focus change from a library launcher to its dialog's Close button.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

it.each([
  {
    title: 'Import history',
    tab: 'imported',
    seed: `const { recordImport } = await import('/src/imported/importHistory.ts');
           recordImport({ at: 1, source: 'test.zip', added: 1, skipped: 0, failed: [] });`,
  },
  {
    title: 'Damaged copies',
    tab: 'mine',
    seed: `const { addRecord } = await import('/src/project/storage.ts');
           await addRecord({ id: 'a~damaged', name: 'Saved copy', gam: '', files: {}, updated: 1 });`,
  },
])(
  'keeps $title open while Enter is held on its launcher',
  async ({ title, tab, seed }) => {
    const { page, close } = await editorBrowser();
    try {
      await page.evaluate(`(async () => {
      ${seed}
      const { renderHome } = await import('/src/editor/shell/home.ts');
      history.replaceState(null, '', '#/?tab=${tab}');
      await renderHome(document.querySelector('#host'), { openProject() {} });
    })()`);
      const launcher = page.getByRole('button', { name: title + '…', exact: true });
      await launcher.waitFor();
      await launcher.focus();
      await page.keyboard.down('Enter');
      const dialog = page.getByRole('dialog', { name: title, exact: true });
      await dialog.waitFor();
      expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
      await page.keyboard.down('Enter');
      expect(await dialog.isVisible()).toBe(true);
      await page.keyboard.up('Enter');
      await page.keyboard.press('Enter');
      await dialog.waitFor({ state: 'detached' });
      expect(await launcher.evaluate((button) => button === document.activeElement)).toBe(true);
    } finally {
      await close();
    }
  },
  30_000,
);
