// Single-game Delete and the Recently deleted dialog, with a fresh browser database per test.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

it('keeps the saved game and explains why when the shelf write fails', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { Project } = await import('/src/editor/core/project.ts');
      const { listProjects, loadRecord } = await import('/src/project/storage.ts');
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const { projectMenuItems } = await import('/src/editor/shell/homeProjectActions.ts');
      await Project.create('Walk Test').saveNow();
      const [game] = await listProjects();
      window.readGame = () => loadRecord(game.id);
      document.body.append(...projectMenuItems(game, async () => {}).filter(Boolean));
      browserShelf.put = async () => { throw new DOMException('Shelf full', 'QuotaExceededError'); };
    })()`);
    const before = await page.evaluate('window.readGame()');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.locator('.toast.error').getByText('Kept “Walk Test” because an Undo copy could not be saved.', { exact: true }).first().waitFor();
    expect(await page.evaluate('window.readGame()')).toEqual(before);
    expect(await page.getByRole('button', { name: 'Undo', exact: true }).count()).toBe(0);
  } finally {
    await close();
  }
});

it('updates the count and moves focus to the remaining Restore button and then Close', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      for (const name of ['First', 'Second']) {
        const record = { id: name, name, gam: '', files: { 'note.txt': Uint8Array.of(65, 66) }, updated: 1 };
        await keepDeleted(browserShelf, { id: name, record, imported: false });
      }
      void showRecentlyDeleted(() => {});
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await dialog.getByText('These 2 games take 4 bytes in this browser.').waitFor();
    await dialog.getByRole('button', { name: 'Restore First' }).focus();
    await page.keyboard.press('Enter');
    await dialog.getByText('This game takes 2 bytes in this browser.').waitFor();
    expect(await dialog.getByRole('button', { name: 'Restore Second' }).evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it('keeps focus on the same game when Restore fails and the shelf order changes', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const keep = (name, time) => keepDeleted(browserShelf, {
        id: name, record: { id: name, name, gam: '', files: {}, updated: 1 }, imported: false
      }, time);
      const now = Date.now();
      await keep('First', now - 1);
      browserShelf.get = async () => {
        await keep('Newer', now);
        throw new Error('Shelf read failed');
      };
      void showRecentlyDeleted(() => {});
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    const first = dialog.getByRole('button', { name: 'Restore First' });
    await first.focus();
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Restore Newer' }).waitFor();
    expect(await first.evaluate((button) => button === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});
