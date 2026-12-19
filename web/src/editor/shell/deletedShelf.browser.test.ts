// Single-game Delete and the Recently deleted dialog, with a fresh browser database per test.
import type { Page } from 'playwright-core';
import { expect, it, vi } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

// Every case starts a fresh Vite server and Chromium browser (3 to 5 s on a quiet machine).
vi.setConfig({ testTimeout: 30_000 });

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

it('keeps Recently deleted open while Enter is held on its launcher', async () => {
  const { page, close } = await editorBrowser(6150);
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { renderHome } = await import('/src/editor/shell/home.ts');
      const record = { id: 'a', name: 'Game A', gam: '', files: {}, updated: 1 };
      await keepDeleted(browserShelf, { id: record.id, record, imported: false });
      history.replaceState(null, '', '#/?tab=mine');
      await renderHome(document.querySelector('#host'), { openProject() {} });
    })()`);
    const launcher = page.getByRole('button', { name: 'Recently deleted…' });
    await launcher.focus();
    await page.keyboard.down('Enter');
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await dialog.waitFor();
    expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
    for (let repeat = 0; repeat < 3; repeat++) {
      await page.keyboard.down('Enter');
      expect(await dialog.isVisible()).toBe(true);
    }
    await page.keyboard.up('Enter');
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'detached' });
    expect(await launcher.evaluate((button) => button === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it.each(['Close', '×'])('closes Recently deleted once while Enter is held on its %s button', async (label) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { renderHome } = await import('/src/editor/shell/home.ts');
      const record = { id: 'a', name: 'Game A', gam: '', files: {}, updated: 1 };
      await keepDeleted(browserShelf, { id: record.id, record, imported: false });
      history.replaceState(null, '', '#/?tab=mine');
      await renderHome(document.querySelector('#host'), { openProject() {} });
      window.dialogsOpened = 0;
      new MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) if (n instanceof HTMLDialogElement) window.dialogsOpened++;
      }).observe(document.body, { childList: true });
    })()`);
    const launcher = page.getByRole('button', { name: 'Recently deleted…' });
    await launcher.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await dialog.waitFor();
    await (label === 'Close' ? dialog.getByText('Close', { exact: true }) : dialog.locator('.modal-close')).focus();
    await page.keyboard.down('Enter');
    await dialog.waitFor({ state: 'detached' });
    for (let repeat = 0; repeat < 8; repeat++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    expect(await page.evaluate(() => (window as unknown as { dialogsOpened: number }).dialogsOpened)).toBe(1);
    expect(await page.locator('dialog').count()).toBe(0);
    expect(await launcher.evaluate((button) => button === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it('opens one Recently deleted dialog when Enter is pressed twice during loading', async () => {
  const { page, close } = await editorBrowser(undefined, { viewport: { width: 320, height: 812 } });
  let releaseImport!: () => void;
  const loading = new Promise<void>((resolve) => (releaseImport = resolve));
  try {
    await page.evaluate(`(async () => {
      await import('/src/editor/shell/editor.css');
      await import('/src/editor/shell/dialogsPhone.css');
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { renderHome } = await import('/src/editor/shell/home.ts');
      const record = { id: 'a', name: 'Game A', gam: '', files: { 'note.txt': Uint8Array.of(65, 66) }, updated: 1 };
      await keepDeleted(browserShelf, { id: record.id, record, imported: false });
      window.readShelf = async () => (await browserShelf.all()).map(game => game.id);
      history.replaceState(null, '', '#/?tab=mine');
      await renderHome(document.querySelector('#host'), { openProject() {} });
    })()`);
    const chunk = '**/editor/shell/recentlyDeletedDialog.ts';
    await page.route(chunk, async (route) => {
      await loading;
      await route.continue();
    });
    const launcher = page.locator('#library').getByRole('button', { name: 'Recently deleted…' });
    await launcher.focus();
    await Promise.all([page.waitForRequest(chunk), page.keyboard.press('Enter')]);
    await page.keyboard.press('Enter');
    // Hold the first shelf read too, so the button can be checked before any rows arrive.
    await page.evaluate(`(async () => {
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const read = browserShelf.all;
      const held = new Promise(resolve => { window.releaseShelfRead = resolve; });
      browserShelf.all = async () => { await held; return read(); };
    })()`);
    releaseImport();

    const dialog = page.getByRole('dialog', { name: 'Recently deleted', exact: true });
    const empty = dialog.getByRole('button', { name: 'Empty now' });
    await dialog.waitFor();
    expect(await page.locator('dialog[open]').count()).toBe(1);
    expect(await empty.isDisabled()).toBe(true);
    await page.evaluate('window.releaseShelfRead()');
    await dialog.getByText('This game takes 2 bytes in this browser.').waitFor();
    expect(await dialog.getByRole('button', { name: 'Restore Game A' }).isVisible()).toBe(true);
    expect(await empty.isEnabled()).toBe(true);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    expect(await page.locator('dialog[open]').count()).toBe(0);
    expect(await launcher.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await page.evaluate('window.readShelf()')).toEqual(['a']);
  } finally {
    releaseImport();
    await close();
  }
});

it.each(['', 'existing'])('returns focus to the library after closing the last restore with search %j', async (search) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { addRecord } = await import('/src/project/storage.ts');
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { renderHome } = await import('/src/editor/shell/home.ts');
      const record = { id: 'restored', name: 'Restored game', gam: '', files: {}, updated: 1 };
      await addRecord({ ...record, id: 'existing', name: 'Existing game' });
      await keepDeleted(browserShelf, { id: record.id, record, imported: false });
      history.replaceState(null, '', '#/?tab=mine&q=' + ${JSON.stringify(search)});
      await renderHome(document.querySelector('#host'), { openProject() {} });
    })()`);
    const library = page.locator('#library');
    const launcher = library.getByRole('button', { name: 'Recently deleted…' });
    await launcher.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await dialog.getByRole('button', { name: 'Restore Restored game' }).focus();
    await page.keyboard.press('Enter');
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    await launcher.waitFor({ state: 'hidden' });
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'detached' });
    const tile = library.locator('[data-key="my:restored"]');
    const target = search ? library.getByRole('tab', { selected: true }) : tile.locator('.tile-select');
    expect(await target.evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    const next = search ? library.getByRole('searchbox') : tile.locator('.tile-more');
    expect(await next.evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

async function startPendingRestore(page: Page, phase: string, search = '') {
  await page.evaluate(`(async () => {
    await import('/src/editor/shell/editor.css');
    await import('/src/editor/shell/dialogsPhone.css');
    const { addRecord } = await import('/src/project/storage.ts');
    const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
    const { renderHome } = await import('/src/editor/shell/home.ts');
    const record = { id: 'restored', name: 'Restored game', gam: '', files: {}, updated: 1 };
    await addRecord({ ...record, id: 'existing', name: 'Existing game' });
    await keepDeleted(browserShelf, { id: record.id, record, imported: false });
    history.replaceState(null, '', '#/?tab=mine&q=' + ${JSON.stringify(search)});
    await renderHome(document.querySelector('#host'), { openProject() {} });
  })()`);
  const library = page.locator('#library');
  const launcher = library.getByRole('button', { name: 'Recently deleted…' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
  const restore = dialog.getByRole('button', { name: 'Restore Restored game' });
  await restore.waitFor();
  await page.evaluate(`(async () => {
    const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
    const method = ${JSON.stringify(phase === 'restore' ? 'get' : 'all')};
    const read = browserShelf[method];
    const pending = new Promise(resolve => { window.releaseShelfRead = resolve; });
    window.shelfReads = 0;
    browserShelf[method] = async (...args) => {
      window.shelfReads++;
      await pending;
      return read(...args);
    };
    // Keep the first button's completion promise even if the user reopens the dialog.
    const button = document.querySelector('.rd-item button');
    const restoreGame = button.onclick;
    button.onclick = (event) => (window.restoreFinished = restoreGame.call(button, event));
  })()`);
  await restore.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction('window.shelfReads > 0');
  return { library, launcher, dialog, restore };
}

async function dismissDuringRestore(page: Page, phase: string, search = '') {
  const { library, launcher, dialog } = await startPendingRestore(page, phase, search);
  // From the last Restore button, Tab reaches Empty now and then footer Close.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await dialog.getByText('Close', { exact: true }).evaluate((el) => el === document.activeElement)).toBe(true);
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'detached' });
  expect(await launcher.evaluate((el) => el === document.activeElement)).toBe(true);
  return async () => {
    await page.evaluate('window.releaseShelfRead(); window.restoreFinished');
    await launcher.waitFor({ state: 'hidden' });
    const tile = library.locator('[data-key="my:restored"]');
    await tile.waitFor({ state: 'attached' });
  };
}

it.each(['', 'existing'])('updates the reopened shelf and returns focus after the last restore with search %j', async (search) => {
  const { page, close } = await editorBrowser();
  try {
    const { library, launcher, dialog } = await startPendingRestore(page, 'restore', search);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await launcher.press('Enter');
    const restore = dialog.getByRole('button', { name: 'Restore Restored game' });
    await restore.waitFor();
    await page.evaluate('window.releaseShelfRead(); window.restoreFinished');
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    await launcher.waitFor({ state: 'hidden' });
    expect(await page.evaluate("import('/src/project/recentlyDeleted.ts').then(({ browserShelf }) => browserShelf.all())")).toEqual([]);
    expect(await restore.count()).toBe(0);
    expect(await dialog.getByText('Nothing was deleted in the last 7 days.').isVisible()).toBe(true);
    expect(await dialog.getByRole('button', { name: 'Empty now' }).isDisabled()).toBe(true);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    const tile = library.locator('[data-key="my:restored"]');
    const target = search ? library.getByRole('tab', { selected: true }) : tile.locator('.tile-select');
    expect(await target.isVisible()).toBe(true);
    expect(await target.evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    const next = search ? library.getByRole('searchbox') : tile.locator('.tile-more');
    expect(await next.evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it('ignores a second Restore for the same game after reopening Recently deleted', async () => {
  const { page, close } = await editorBrowser();
  try {
    const { launcher, dialog, restore } = await startPendingRestore(page, 'restore');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await launcher.press('Enter');
    await restore.press('Enter');
    const readsBeforeRelease = await page.evaluate('window.shelfReads');
    await page.evaluate('window.releaseShelfRead(); window.restoreFinished');

    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    const savedIds = await page.evaluate(
      "import('/src/project/storage.ts').then(async ({ listProjects }) => (await listProjects()).map(game => game.id).sort())",
    );
    expect(savedIds).toEqual(['existing', 'restored']);
    expect(await dialog.locator('.toast > span[aria-hidden="true"]').allTextContents()).toEqual(['Brought back “Restored game”.']);
    expect(readsBeforeRelease).toBe(1);
  } finally {
    await close();
  }
});

it.each([
  ['restore', '', false],
  ['restore', 'existing', false],
  ['home refresh', '', false],
  ['home refresh', 'existing', false],
  ['restore', '', true],
  ['home refresh', '', true],
])('repairs focus after closing during pending %s with search %j and user movement %j', async (phase, search, moveFocus) => {
  const { page, close } = await editorBrowser();
  try {
    const finishRestore = await dismissDuringRestore(page, phase, search);
    const library = page.locator('#library');
    const searchbox = library.getByRole('searchbox');
    if (moveFocus) await searchbox.focus();
    await finishRestore();
    const tile = library.locator('[data-key="my:restored"]');
    const target = moveFocus ? searchbox : search ? library.getByRole('tab', { selected: true }) : tile.locator('.tile-select');
    await page.waitForFunction(() => {
      const active = document.activeElement;
      return active !== document.body && active?.checkVisibility();
    });
    expect(await target.isVisible()).toBe(true);
    expect(await target.evaluate((el) => el === document.activeElement && el instanceof HTMLElement && el.tabIndex >= 0)).toBe(true);
    await page.keyboard.press('Tab');
    const next = moveFocus ? library.getByRole('button', { name: '+ New game', exact: true }) : search ? searchbox : tile.locator('.tile-more');
    expect(await next.evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it.each([
  ['existing tile', '[data-key="my:existing"] .tile-select', '[data-key="my:existing"] .tile-more'],
  ['category tab', '#lib-tab-cd', '.lib-search'],
])('keeps the same %s focused when the pending restore redraws the library', async (name, selector, next) => {
  const { page, close } = await editorBrowser();
  try {
    const finishRestore = await dismissDuringRestore(page, 'restore');
    const target = page.locator('#library').locator(selector);
    await target.focus();
    const original = await target.elementHandle();
    expect(await target.evaluate((el) => el === document.activeElement)).toBe(true);
    await finishRestore();
    expect(await original?.evaluate((el) => el.isConnected)).toBe(name === 'category tab');
    expect(await target.evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.locator(next).evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it.each(['restore', 'home refresh'])('keeps More focused and opens its actions after a pending %s', async (phase) => {
  const { page, close } = await editorBrowser();
  try {
    const finishRestore = await dismissDuringRestore(page, phase);
    const tile = page.locator('[data-key="my:existing"]');
    await tile.locator('.tile-select').focus();
    await page.keyboard.press('Tab');
    const more = tile.locator('.tile-more');
    const original = await more.elementHandle();
    expect(await more.evaluate((el) => el === document.activeElement)).toBe(true);
    const hash = await page.evaluate(() => location.hash);
    await finishRestore();
    // Shelf counts no longer delay tile replacement; a held restore still does.
    expect(await original?.evaluate((el) => el.isConnected)).toBe(phase === 'home refresh');
    // Keep going on a focus failure to expose what Enter would actually activate.
    expect.soft(await page.evaluate(() => document.activeElement?.className)).toBe('tile-more');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => location.hash)).toBe(hash);
    const actions = page.getByRole('dialog', { name: 'Actions for Existing game', exact: true });
    await actions.waitFor({ state: 'visible' });
    expect(await more.getAttribute('aria-expanded')).toBe('true');
    expect(await actions.getByRole('button', { name: 'Rename…', exact: true }).isVisible()).toBe(true);
  } finally {
    await close();
  }
});

it.each(['.lib-drop-pick', '.lib-drop-folder'])('keeps focus on the reused import control %s after a pending restore', async (selector) => {
  const { page, close } = await editorBrowser();
  try {
    const finishRestore = await dismissDuringRestore(page, 'restore');
    const target = page.locator(selector);
    await target.focus();
    const original = await target.elementHandle();
    expect(await target.evaluate((el) => el === document.activeElement)).toBe(true);
    await page.evaluate(`(() => {
      const tile = document.querySelector('.lib-drop-tile');
      window.importTileDetached = false;
      new MutationObserver(records => {
        if (records.some(record => [...record.removedNodes].includes(tile))) window.importTileDetached = true;
      }).observe(tile.parentElement, { childList: true });
    })()`);
    await finishRestore();
    expect(await page.evaluate('window.importTileDetached')).toBe(true);
    expect(await original?.evaluate((el) => el.isConnected)).toBe(true);
    expect(await target.evaluate((el, original) => el === original, original)).toBe(true);
    expect(await target.evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it('returns focus to search when the focused game disappears during a pending restore', async () => {
  const { page, close } = await editorBrowser();
  try {
    const finishRestore = await dismissDuringRestore(page, 'restore');
    const existing = page.locator('[data-key="my:existing"] .tile-select');
    await existing.focus();
    await page.evaluate("import('/src/project/storage.ts').then(({ deleteProject }) => deleteProject('existing'))");
    await finishRestore();
    expect(await existing.count()).toBe(0);
    expect(await page.getByRole('searchbox').evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});

it.each([
  ['Close', 'restore'],
  ['Close', 'list refresh'],
  ['the heading', 'restore'],
  ['the heading', 'list refresh'],
])('keeps focus after the user moves to %s during the pending %s', async (target, phase) => {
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
    await page.evaluate(`(async () => {
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const method = ${JSON.stringify(phase === 'restore' ? 'get' : 'all')};
      const read = browserShelf[method];
      const pending = new Promise(resolve => { window.releaseShelfRead = resolve; });
      browserShelf[method] = async (...args) => {
        window.shelfReadPending = true;
        await pending;
        return read(...args);
      };
    })()`);
    const first = dialog.getByRole('button', { name: 'Restore First' });
    await first.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction('window.shelfReadPending === true');
    const closeButton = dialog.getByText('Close', { exact: true });
    // Chromium focuses the dialog when its non-focusable heading is clicked.
    const expectedFocus = target === 'Close' ? closeButton : dialog;
    if (target === 'Close') await closeButton.focus();
    else await dialog.getByRole('heading', { name: 'Recently deleted' }).click();
    expect(await expectedFocus.evaluate((el) => el === document.activeElement)).toBe(true);
    await page.evaluate('window.releaseShelfRead()');
    await first.waitFor({ state: 'detached' });
    await dialog.getByText('This game takes 2 bytes in this browser.').waitFor();
    expect(await expectedFocus.evaluate((el) => el === document.activeElement)).toBe(true);
    if (target === 'the heading') {
      await page.keyboard.press('Enter');
      const remaining = await page.evaluate(
        `import('/src/project/recentlyDeleted.ts').then(async ({ browserShelf }) => (await browserShelf.all()).map(g => g.id))`,
      );
      expect(remaining).toEqual(['Second']);
    }
  } finally {
    await close();
  }
});

it.each(['restore', 'list refresh'])('keeps the tabbed-to game focused after the pending %s redraw', async (phase) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { listProjects } = await import('/src/project/storage.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const now = Date.now();
      for (const [index, name] of ['First', 'Second', 'Third'].entries()) {
        const record = { id: name, name, gam: '', files: {}, updated: 1 };
        await keepDeleted(browserShelf, { id: name, record, imported: false }, now - index);
      }
      window.readSaved = async () => (await listProjects()).map(game => game.name).sort();
      window.readShelf = async () => (await browserShelf.all()).map(game => game.name).sort();
      void showRecentlyDeleted(() => {});
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await dialog.getByText('These 3 games take 0 bytes in this browser.').waitFor();
    await page.evaluate(`(async () => {
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const method = ${JSON.stringify(phase === 'restore' ? 'get' : 'all')};
      const read = browserShelf[method];
      const pending = new Promise(resolve => { window.releaseShelfRead = resolve; });
      browserShelf[method] = async (...args) => {
        window.shelfReadPending = true;
        await pending;
        return read(...args);
      };
    })()`);
    const first = dialog.getByRole('button', { name: 'Restore First' });
    const third = dialog.getByRole('button', { name: 'Restore Third' });
    await first.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction('window.shelfReadPending === true');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await third.evaluate((button) => button === document.activeElement)).toBe(true);
    await page.evaluate('window.releaseShelfRead()');
    await first.waitFor({ state: 'detached' });
    await dialog.getByText('These 2 games take 0 bytes in this browser.').waitFor();
    expect(await third.evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    await third.waitFor({ state: 'detached' });
    await dialog.getByText('This game takes 0 bytes in this browser.').waitFor();
    expect(await page.evaluate('window.readSaved()')).toEqual(['First', 'Third']);
    expect(await page.evaluate('window.readShelf()')).toEqual(['Second']);
  } finally {
    await close();
  }
});

async function openRestoreRows(page: Page) {
  await page.evaluate(`(async () => {
    await import('/src/editor/shell/editor.css');
    await import('/src/editor/shell/home.css');
    await import('/src/editor/shell/dialogsPhone.css');
    const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
    const { listProjects } = await import('/src/project/storage.ts');
    const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
    const now = Date.now();
    for (const [index, id] of ['A', 'B', 'C'].entries()) {
      const record = { id, name: id, gam: '', files: {}, updated: 1 };
      await keepDeleted(browserShelf, { id, record, imported: false }, now - index);
    }
    const read = browserShelf.get;
    const pending = new Promise(resolve => { window.releaseRestore = resolve; });
    browserShelf.get = async id => {
      if (id === 'A') {
        window.restorePending = true;
        await pending;
      }
      return read(id);
    };
    window.readSaved = async () => (await listProjects()).map(game => game.id).sort();
    window.readShelf = async () => (await browserShelf.all()).map(game => game.id);
    window.clicks = [];
    document.addEventListener('click', event => {
      const id = event.target instanceof HTMLButtonElement ? event.target.dataset.gameId : undefined;
      if (id) window.clicks.push(id);
    });
    void showRecentlyDeleted(() => {});
  })()`);
  const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
  const first = dialog.getByRole('button', { name: 'Restore A', exact: true });
  const second = dialog.getByRole('button', { name: 'Restore B', exact: true });
  return { first, second };
}

it.each(['Space', 'mouse'])('finishes a %s press on Restore B across the redraw after restoring A', async (input) => {
  const { page, close } = await editorBrowser();
  try {
    const { first, second } = await openRestoreRows(page);
    await first.click();
    await page.waitForFunction('window.restorePending === true');
    const before = await second.boundingBox();
    expect(before).not.toBeNull();
    if (input === 'Space') {
      await second.focus();
      await page.keyboard.down('Space');
    } else {
      await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2);
      await page.mouse.down();
    }
    await page.evaluate('window.releaseRestore()');
    await first.waitFor({ state: 'detached' });
    if (input === 'Space') await page.keyboard.up('Space');
    else {
      // Production CSS recenters the shorter dialog; release at the original coordinates.
      const after = await second.boundingBox();
      expect(after).not.toBeNull();
      expect(after!.y).not.toBe(before!.y);
      await page.mouse.up();
    }
    expect(await page.evaluate('window.clicks')).toEqual(['A', 'B']);
    await second.waitFor({ state: 'detached' });
    expect(await page.evaluate('window.readSaved()')).toEqual(['A', 'B']);
    expect(await page.evaluate('window.readShelf()')).toEqual(['C']);
  } finally {
    await close();
  }
});

it('restores B after a stationary hold across A recentering the dialog and a one-pixel mouse move', async () => {
  const { page, close } = await editorBrowser(undefined, { viewport: { width: 390, height: 812 } });
  try {
    const { first, second } = await openRestoreRows(page);
    await first.click();
    await page.waitForFunction('window.restorePending === true');
    const { x, y } = await second.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return { x: Math.floor(rect.left + rect.width / 2), y: Math.floor(rect.top + rect.height / 2) };
    });
    const hitsButton = (clientX: number) => second.evaluate((button, point) => button.contains(document.elementFromPoint(point.x, point.y)), { x: clientX, y });
    expect(await hitsButton(x)).toBe(true);
    expect(await hitsButton(x + 1)).toBe(true);
    await page.mouse.move(x, y);
    await page.mouse.down();

    await page.evaluate('window.releaseRestore()');
    await first.waitFor({ state: 'detached' });
    // The pointer stayed still while B's edge moved past it.
    expect(await hitsButton(x)).toBe(false);
    expect(await hitsButton(x + 1)).toBe(false);
    expect(await page.evaluate('window.clicks')).toEqual(['A']);
    await page.mouse.move(x + 1, y);
    await page.mouse.up();

    expect(await page.evaluate('window.clicks')).toEqual(['A', 'B']);
    await second.waitFor({ state: 'detached' });
    expect(await page.evaluate('window.readSaved()')).toEqual(['A', 'B']);
    expect(await page.evaluate('window.readShelf()')).toEqual(['C']);
  } finally {
    await close();
  }
});

it('restores B once after a six-pixel move inside its button and a stationary release after A moves the row', async () => {
  const { page, close } = await editorBrowser();
  try {
    const { first, second } = await openRestoreRows(page);
    await first.click();
    await page.waitForFunction('window.restorePending === true');
    const { x, y } = await second.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return { x: Math.floor(rect.left + rect.width / 2), y: Math.floor(rect.top + rect.height / 2) };
    });
    const hitsButton = (clientX: number) => second.evaluate((button, point) => button.contains(document.elementFromPoint(point.x, point.y)), { x: clientX, y });
    await page.mouse.move(x, y);
    expect(await hitsButton(x)).toBe(true);
    await page.mouse.down();
    await page.mouse.move(x + 6, y);
    expect(await hitsButton(x + 6)).toBe(true);

    await page.evaluate('window.releaseRestore()');
    await first.waitFor({ state: 'detached' });
    expect(await hitsButton(x + 6)).toBe(false);
    expect(await page.evaluate('window.clicks')).toEqual(['A']);
    expect(await page.evaluate('window.readSaved()')).toEqual(['A']);
    expect(await page.evaluate('window.readShelf()')).toEqual(['B', 'C']);

    await page.mouse.up();
    expect(await page.evaluate('window.clicks')).toEqual(['A', 'B']);
    await second.waitFor({ state: 'detached' });
    expect(await page.evaluate('window.readSaved()')).toEqual(['A', 'B']);
    expect(await page.evaluate('window.readShelf()')).toEqual(['C']);
  } finally {
    await close();
  }
});

it.each(['wheel', 'scroll', 'none'])('handles a stationary Restore hold with %s scrolling', async (scroll) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      await import('/src/editor/shell/editor.css');
      await import('/src/editor/shell/home.css');
      await import('/src/editor/shell/dialogsPhone.css');
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { listProjects } = await import('/src/project/storage.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const now = Date.now();
      const ids = Array.from({ length: 20 }, (_, index) => String.fromCharCode(65 + index));
      for (const [index, id] of ids.entries()) {
        const record = { id, name: id, gam: '', files: {}, updated: 1 };
        await keepDeleted(browserShelf, { id, record, imported: false }, now - index);
      }
      window.readSaved = async () => (await listProjects()).map(game => game.id).sort();
      window.readShelf = async () => (await browserShelf.all()).map(game => game.id);
      window.clicks = [];
      document.addEventListener('click', event => {
        const id = event.target instanceof HTMLButtonElement ? event.target.dataset.gameId : undefined;
        if (id) window.clicks.push(id);
      });
      void showRecentlyDeleted(() => {});
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    const first = dialog.getByRole('button', { name: 'Restore A', exact: true });
    const second = dialog.getByRole('button', { name: 'Restore B', exact: true });
    const shelfBefore = await page.evaluate<string[]>('window.readShelf()');
    const before = await first.boundingBox();
    const next = await second.boundingBox();
    expect(before).not.toBeNull();
    expect(next).not.toBeNull();
    const x = Math.floor(before!.x + before!.width / 2);
    const y = Math.floor(before!.y + before!.height / 2);
    const distance = next!.y - before!.y;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.evaluate(`window.heldPointerMoves = 0; document.addEventListener('pointermove', () => window.heldPointerMoves++);`);
    if (scroll !== 'none') {
      if (scroll === 'wheel') await page.mouse.wheel(0, distance);
      else
        await dialog.locator('.rd-list').evaluate(
          (list, delta) =>
            new Promise<void>((resolve) => {
              list.addEventListener('scroll', () => resolve(), { once: true });
              list.scrollTop += delta;
            }),
          distance,
        );
      // B occupies A's old position without any pointer movement during the hold.
      await page.waitForFunction(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('aria-label') === 'Restore B', { x, y });
    }
    await page.mouse.up();
    expect(await page.evaluate('window.heldPointerMoves')).toBe(0);
    if (scroll === 'none') {
      await first.waitFor({ state: 'detached' });
      expect(await page.evaluate('window.clicks')).toEqual(['A']);
      expect(await page.evaluate('window.readSaved()')).toEqual(['A']);
      expect(await page.evaluate('window.readShelf()')).toEqual(shelfBefore.filter((id: string) => id !== 'A'));
    } else {
      expect(await page.evaluate('window.clicks')).toEqual([]);
      expect(await page.evaluate('window.readSaved()')).toEqual([]);
      expect(await page.evaluate('window.readShelf()')).toEqual(shelfBefore);
      await second.click();
      await second.waitFor({ state: 'detached' });
      expect(await page.evaluate('window.clicks')).toEqual(['B']);
      expect(await page.evaluate('window.readSaved()')).toEqual(['B']);
      expect(await page.evaluate('window.readShelf()')).toEqual(shelfBefore.filter((id: string) => id !== 'B'));
    }
  } finally {
    await close();
  }
});

it('cancels Restore when the mouse moves three pixels across the button edge', async () => {
  const { page, close } = await editorBrowser();
  try {
    const { second } = await openRestoreRows(page);
    const { x, y } = await second.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return { x: Math.ceil(rect.right) - 1, y: Math.floor(rect.top + rect.height / 2) };
    });
    const hitsButton = (clientX: number) => second.evaluate((button, point) => button.contains(document.elementFromPoint(point.x, point.y)), { x: clientX, y });
    await page.mouse.move(x, y);
    expect(await hitsButton(x)).toBe(true);
    await page.mouse.down();
    await page.mouse.move(x + 3, y);
    expect(await hitsButton(x + 3)).toBe(false);
    await page.mouse.up();
    expect(await page.evaluate('window.clicks')).toEqual([]);
    expect(await page.evaluate('window.readSaved()')).toEqual([]);
    expect(await page.evaluate('window.readShelf()')).toEqual(['A', 'B', 'C']);
  } finally {
    await close();
  }
});

it.each([
  { gesture: 'a stationary touch press', move: 0, restored: true },
  { gesture: 'a one-pixel touch move inside the button', move: -1, restored: true },
  { gesture: 'a three-pixel touch drag across the button edge', move: 3, restored: false },
])('handles $gesture on Restore', async ({ move, restored }) => {
  const { page, close } = await editorBrowser(undefined, { hasTouch: true });
  try {
    const { second } = await openRestoreRows(page);
    const { x, y } = await second.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return { x: Math.ceil(rect.right) - 1, y: Math.floor(rect.top + rect.height / 2) };
    });
    const hitsButton = (clientX: number) => second.evaluate((button, point) => button.contains(document.elementFromPoint(point.x, point.y)), { x: clientX, y });
    expect(await hitsButton(x)).toBe(true);
    await page.evaluate(`{
      const button = document.querySelector('[data-game-id="B"]');
      const restore = button.onclick;
      button.onclick = event => (window.restoreFinished = restore.call(button, event));
    }`);
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    if (move) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + move, y }] });
    expect(await hitsButton(x + move)).toBe(restored);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // Chromium still clicks the original touch target after capture is released outside it.
    expect(await page.evaluate('window.clicks')).toEqual(['B']);
    await page.evaluate('window.restoreFinished');
    expect(await page.evaluate('window.readSaved()')).toEqual(restored ? ['B'] : []);
    expect(await page.evaluate('window.readShelf()')).toEqual(restored ? ['A', 'C'] : ['A', 'B', 'C']);
    if (!restored) {
      // Canceling a gesture must not prevent the next deliberate tap on the same button.
      await second.tap();
      await page.evaluate('window.restoreFinished');
      expect(await page.evaluate('window.readSaved()')).toEqual(['B']);
      expect(await page.evaluate('window.readShelf()')).toEqual(['A', 'C']);
    }
  } finally {
    await close();
  }
});

it.each([false, true])('cancels a Restore press dragged outside the dialog (concurrent redraw: %s)', async (redraw) => {
  const { page, close } = await editorBrowser();
  try {
    const { first, second } = await openRestoreRows(page);
    if (redraw) {
      await first.click();
      await page.waitForFunction('window.restorePending === true');
    }
    await second.hover();
    await page.mouse.down();
    if (redraw) {
      await page.evaluate('window.releaseRestore()');
      await first.waitFor({ state: 'detached' });
    }
    await page.mouse.move(10, 10);
    await page.mouse.up();
    expect(await page.evaluate('window.clicks')).toEqual(redraw ? ['A'] : []);
    expect(await page.evaluate('window.readShelf()')).toEqual(redraw ? ['B', 'C'] : ['A', 'B', 'C']);
    expect(await page.evaluate('window.readSaved()')).toEqual(redraw ? ['A'] : []);
  } finally {
    await close();
  }
});

it.each(['restore', 'list refresh'])('moves focus to Close when another tab restores the focused game during the pending %s', async (phase) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { listProjects } = await import('/src/project/storage.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const now = Date.now();
      for (const [index, name] of ['A', 'B', 'C', 'D', 'E', 'F', 'G'].entries()) {
        const record = { id: name, name, gam: '', files: {}, updated: 1 };
        await keepDeleted(browserShelf, { id: name, record, imported: false }, now - index);
      }
      window.readSaved = async () => (await listProjects()).map(game => game.name).sort();
      window.readShelf = async () => (await browserShelf.all()).map(game => game.name).sort();
      window.restoreClicks = [];
      document.addEventListener('click', event => {
        const label = event.target.closest('button')?.getAttribute('aria-label');
        if (label?.startsWith('Restore ')) window.restoreClicks.push(label);
      });
      void showRecentlyDeleted(() => {});
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await dialog.getByText('These 7 games take 0 bytes in this browser.').waitFor();
    await page.evaluate(`(async () => {
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const method = ${JSON.stringify(phase === 'restore' ? 'get' : 'all')};
      const read = browserShelf[method];
      const pending = new Promise(resolve => { window.releaseShelfRead = resolve; });
      browserShelf[method] = async (...args) => {
        // Pause only tab one's read; the other tab must restore through the real shelf.
        if (method === 'all' || args[0] === 'A') {
          window.shelfReadPending = true;
          await pending;
        }
        return read(...args);
      };
    })()`);
    const first = dialog.getByRole('button', { name: 'Restore A', exact: true });
    await first.click();
    await page.waitForFunction('window.shelfReadPending === true');
    for (let index = 0; index < 5; index++) await page.keyboard.press('Tab');
    expect(await dialog.getByRole('button', { name: 'Restore F', exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
    // Calling production bringBack against the same IndexedDB simulates the second tab.
    expect(await page.evaluate(`import('/src/editor/shell/deletedShelf.ts').then(({ bringBack }) => bringBack('F'))`)).toEqual({
      name: 'F',
      alreadyRestored: false,
    });
    await page.evaluate('window.releaseShelfRead()');
    await first.waitFor({ state: 'detached' });
    await dialog.getByText('These 5 games take 0 bytes in this browser.').waitFor();
    expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
    expect(await page.evaluate('window.restoreClicks')).toEqual(['Restore A']);
    expect(await page.evaluate('window.readSaved()')).toEqual(['A', 'F']);
    expect(await page.evaluate('window.readShelf()')).toEqual(['B', 'C', 'D', 'E', 'G']);
  } finally {
    await close();
  }
});

it.each(['restore', 'list refresh'])('moves focus from Empty now to Close after the last pending %s', async (phase) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const record = { id: 'First', name: 'First', gam: '', files: {}, updated: 1 };
      await keepDeleted(browserShelf, { id: 'First', record, imported: false });
      void showRecentlyDeleted(() => {});
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await dialog.getByText('This game takes 0 bytes in this browser.').waitFor();
    await page.evaluate(`(async () => {
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const method = ${JSON.stringify(phase === 'restore' ? 'get' : 'all')};
      const read = browserShelf[method];
      const pending = new Promise(resolve => { window.releaseShelfRead = resolve; });
      browserShelf[method] = async (...args) => {
        window.shelfReadPending = true;
        await pending;
        return read(...args);
      };
    })()`);
    await dialog.getByRole('button', { name: 'Restore First' }).focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction('window.shelfReadPending === true');
    const empty = dialog.getByRole('button', { name: 'Empty now', exact: true });
    await page.keyboard.press('Tab');
    expect(await empty.evaluate((button) => button === document.activeElement)).toBe(true);
    await page.evaluate('window.releaseShelfRead()');
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await empty.isDisabled()).toBe(true);
    expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
  } finally {
    await close();
  }
});

it('focuses footer Close after confirming a bulk Empty now from the keyboard', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      for (const name of ['First', 'Second']) {
        const record = { id: name, name, gam: '', files: {}, updated: 1 };
        await keepDeleted(browserShelf, { id: name, record, imported: false });
      }
      void showRecentlyDeleted(() => {});
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted', exact: true });
    await dialog.getByText('These 2 games take 0 bytes in this browser.').waitFor();
    const empty = dialog.getByRole('button', { name: 'Empty now' });
    await empty.focus();
    await page.keyboard.press('Enter');
    const confirmation = page.getByRole('dialog', { name: 'Empty Recently deleted' });
    await confirmation.getByRole('button', { name: 'Empty now' }).focus();
    await page.keyboard.press('Enter');
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    expect(await empty.isDisabled()).toBe(true);
    expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
  } finally {
    await close();
  }
});

it.each(['Enter', 'Escape'])('focuses footer Close when %s dismisses a confirmation whose opener became disabled', async (key) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const record = { id: 'First', name: 'First', gam: '', files: {}, updated: 1 };
      await keepDeleted(browserShelf, { id: record.id, record, imported: false });
      const pending = new Promise(resolve => { window.finishRefresh = resolve; });
      void showRecentlyDeleted(() => pending);
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted', exact: true });
    await dialog.getByRole('button', { name: 'Restore First' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const confirmation = page.getByRole('dialog', { name: 'Empty Recently deleted' });
    const confirm = confirmation.getByRole('button', { name: 'Empty now' });
    await confirm.focus();
    await page.evaluate('window.finishRefresh()');
    // The outer dialog is inert while the focused confirmation button is still present.
    await page.getByText('Nothing was deleted in the last 7 days.').waitFor();
    expect(await confirm.evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press(key);
    await confirmation.waitFor({ state: 'detached' });
    expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
  } finally {
    await close();
  }
});

it('requires releasing Enter before repeating Restore, restoring another game or closing Recently deleted', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { listProjects } = await import('/src/project/storage.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const now = Date.now();
      for (const [index, name] of ['First', 'Second'].entries()) {
        const record = { id: name, name, gam: '', files: {}, updated: 1 };
        await keepDeleted(browserShelf, { id: name, record, imported: false }, now - index);
      }
      window.readSaved = async () => (await listProjects()).map(game => game.name);
      window.readShelf = async () => (await browserShelf.all()).map(game => game.name);
      // Clicks fire synchronously, so an unintended async restore cannot escape the assertions.
      window.restoreClicks = [];
      document.addEventListener('click', event => {
        const label = event.target.closest('button')?.getAttribute('aria-label');
        if (label?.startsWith('Restore ')) window.restoreClicks.push(label);
      });
      window.refreshCalls = 0;
      const pending = new Promise(resolve => { window.releaseRefresh = resolve; });
      void showRecentlyDeleted(() => {
        window.refreshCalls++;
        return pending;
      });
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    const first = dialog.getByRole('button', { name: 'Restore First' });
    await first.focus();
    await page.keyboard.down('Enter');
    await page.waitForFunction('window.refreshCalls === 1');
    expect(await first.evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.down('Enter');
    expect(await page.evaluate('window.restoreClicks')).toEqual(['Restore First']);
    expect(await page.evaluate('window.refreshCalls')).toBe(1);
    expect(await dialog.locator('.toast.error').count()).toBe(0);
    await page.evaluate('window.releaseRefresh()');
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Restore Second');

    await page.keyboard.down('Enter'); // repeat: true, with no intervening keyup
    expect(await page.evaluate('window.restoreClicks')).toEqual(['Restore First']);
    expect(await page.evaluate('window.readSaved()')).toEqual(['First']);
    expect(await page.evaluate('window.readShelf()')).toEqual(['Second']);
    expect(await dialog.isVisible()).toBe(true);

    await page.keyboard.up('Enter');
    await page.keyboard.down('Enter');
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    expect(await dialog.getByText('Close', { exact: true }).evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.down('Enter');
    expect(await dialog.isVisible()).toBe(true);
    expect(await page.evaluate('window.restoreClicks')).toEqual(['Restore First', 'Restore Second']);
    expect(await page.evaluate('window.readSaved()')).toEqual(['First', 'Second']);
    expect(await page.evaluate('window.readShelf()')).toEqual([]);

    await page.keyboard.up('Enter');
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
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

it.each([false, true])('recovers after reloading before shelf removal with later edits %s', async (edit) => {
  const { page, close } = await editorBrowser();
  try {
    const openShelf = () =>
      page.evaluate(`import('/src/editor/shell/recentlyDeletedDialog.ts').then(({ showRecentlyDeleted }) => { void showRecentlyDeleted(() => {}); })`);
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      for (const id of ['First', 'Second']) {
        const record = { id, name: id, gam: '', files: { 'note.txt': Uint8Array.of(65, 66) }, updated: 1, companion: { releaseNotes: { '1.0': 'Original' } } };
        await keepDeleted(browserShelf, { id, record, imported: false });
      }
      browserShelf.remove = () => {
        window.removalPending = true;
        return new Promise(() => {});
      };
    })()`);
    await openShelf();
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    const restore = dialog.getByRole('button', { name: 'Restore First' });
    await restore.click();
    await page.waitForFunction('window.removalPending');
    const readRecord = () => page.evaluate(`import('/src/project/storage.ts').then(({ loadRecord }) => loadRecord('First'))`);
    if (edit)
      await page.evaluate(
        `import('/src/project/storage.ts').then(({ updateCompanion }) => updateCompanion('First', () => ({ releaseNotes: { '1.0': 'Edited' } })))`,
      );
    const before = await readRecord();
    expect(before).toMatchObject({ id: 'First', updated: 1 });
    await page.reload();
    await openShelf();
    const readCopy = () => page.evaluate(`import('/src/project/recentlyDeleted.ts').then(({ browserShelf }) => browserShelf.get('First'))`);
    if (edit) {
      await restore.click();
      await page.locator('.toast.error').getByText('The saved game differs from the deleted copy. Both were kept.', { exact: true }).first().waitFor();
      expect(await readCopy()).toMatchObject({ record: { companion: { releaseNotes: { '1.0': 'Original' } } } });
      expect(await restore.isVisible()).toBe(true);
    } else {
      await dialog.getByText('This game takes 2 bytes in this browser.').waitFor();
      await page.getByText('“First” was already restored. Removed it from Recently deleted.', { exact: true }).first().waitFor();
      expect(await restore.count()).toBe(0);
      expect(await readCopy()).toBeUndefined();
    }
    expect(await dialog.getByRole('button', { name: 'Restore Second' }).isVisible()).toBe(true);
    expect(await page.evaluate(`import('/src/project/storage.ts').then(async ({ listProjects }) => (await listProjects()).map(game => game.id))`)).toEqual([
      'First',
    ]);
    expect(await readRecord()).toEqual(before);
  } finally {
    await close();
  }
});

it('finishes a matching restore on retry and preserves a backup while Delete is pending', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { browserShelf, keepDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { addRecord } = await import('/src/project/storage.ts');
      const { deleteToShelf } = await import('/src/editor/shell/deletedShelf.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      const record = { id: 'saved', name: 'Saved', gam: '', files: {}, updated: 1 };
      await keepDeleted(browserShelf, { id: record.id, record, imported: false });
      window.addSaved = () => addRecord(record);
      window.deleteAgain = async () => {
        const purge = browserShelf.purge;
        browserShelf.purge = async (now) => {
          browserShelf.purge = purge;
          await new Promise(resolve => { window.resumeDelete = resolve; });
          await purge(now);
        };
        await deleteToShelf(record.id);
      };
      window.readCopy = () => browserShelf.get(record.id);
      window.openShelf = () => { void showRecentlyDeleted(() => {}); };
      window.openShelf();
    })()`);
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    const restore = dialog.getByRole('button', { name: 'Restore Saved' });
    await restore.waitFor();
    await page.evaluate('window.addSaved()');
    await restore.click();
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    await page.getByText('“Saved” was already restored. Removed it from Recently deleted.', { exact: true }).first().waitFor();
    expect(await page.evaluate('window.readCopy()')).toBeUndefined();
    expect(await page.evaluate(`import('/src/editor/shell/deletedShelf.ts').then(({ bringBack }) => bringBack('saved'))`)).toEqual({
      name: 'Saved',
      alreadyRestored: true,
    });

    await dialog.getByText('Close', { exact: true }).click();
    await page.evaluate('void (window.deletion = window.deleteAgain())');
    await page.waitForFunction('!!window.resumeDelete');
    await page.evaluate('window.openShelf()');
    await restore.click();
    await page.locator('.toast.error').getByText('The game is still saved. Its deleted copy was kept.', { exact: true }).first().waitFor();
    await page.evaluate('window.resumeDelete(); window.deletion');
    expect(await page.evaluate('window.readCopy()')).toMatchObject({ id: 'saved' });
    await restore.click();
    await dialog.getByText('Nothing was deleted in the last 7 days.').waitFor();
    expect(await page.evaluate(`import('/src/project/storage.ts').then(({ loadRecord }) => loadRecord('saved'))`)).toMatchObject({ id: 'saved' });
  } finally {
    await close();
  }
});

it.each(['Restore', 'Undo with an emptied shelf'])('%s preserves edits saved under the deleted game’s ID', async (action) => {
  const { page, close } = await editorBrowser();
  try {
    await page.evaluate(`(async () => {
      const { Project } = await import('/src/editor/core/project.ts');
      const { listProjects, loadProject, loadRecord, saveProject } = await import('/src/project/storage.ts');
      const { browserShelf } = await import('/src/project/recentlyDeleted.ts');
      const { projectMenuItems } = await import('/src/editor/shell/homeProjectActions.ts');
      const { showRecentlyDeleted } = await import('/src/editor/shell/recentlyDeletedDialog.ts');
      await Project.create('Reload probe').saveNow();
      const [game] = await listProjects();
      const { record, files } = await loadProject(game.id);
      window.readGame = () => loadRecord(game.id);
      window.readShelf = () => browserShelf.get(game.id);
      window.emptyShelf = () => browserShelf.clear();
      window.openShelf = () => { void showRecentlyDeleted(() => {}); };
      window.saveEdit = async () => {
        files.set('note.txt', Uint8Array.of(99, 100));
        await saveProject(game.id, game.name, record.gam, files);
      };
      document.body.append(...projectMenuItems(game, async () => {}).filter(Boolean));
    })()`);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    const undo = page.getByRole('button', { name: 'Undo', exact: true });
    await undo.waitFor();
    expect(await page.evaluate('window.readGame()')).toBeUndefined();
    const kept = await page.evaluate('window.readShelf()');
    expect(kept).toMatchObject({ name: 'Reload probe' });

    // Delete finished normally. Saving the open copy under its old ID seeds the same durable
    // state as reloading after the shelf commit and editing the still-present game.
    await page.evaluate('window.saveEdit()');
    const edited = await page.evaluate('window.readGame()');
    if (action === 'Restore') {
      await page.evaluate('window.openShelf()');
      await page.getByRole('dialog', { name: 'Recently deleted' }).getByRole('button', { name: 'Restore Reload probe' }).click();
    } else {
      await page.evaluate('window.emptyShelf()');
      await undo.click();
    }
    const message =
      action === 'Restore'
        ? 'The saved game differs from the deleted copy. Both were kept.'
        : 'This game is already saved in this browser. Its saved version was kept.';
    await page.locator('.toast.error').getByText(message, { exact: true }).first().waitFor();
    expect(await page.evaluate('window.readGame()')).toEqual(edited);
    expect(await page.evaluate("window.readGame().then(record => Array.from(record.files['note.txt']))")).toEqual([99, 100]);
    if (action === 'Restore') expect(await page.evaluate('window.readShelf()')).toEqual(kept);
  } finally {
    await close();
  }
});

it('keeps a conflicted older copy when the newer game under the same ID is deleted (Q1112)', async () => {
  const { page, close } = await editorBrowser();
  try {
    const result = await page.evaluate(`(async () => {
      const { saveProject, loadRecord } = await import('/src/project/storage.ts');
      const { browserShelf, listDeleted } = await import('/src/project/recentlyDeleted.ts');
      const { deleteToShelf, bringBack } = await import('/src/editor/shell/deletedShelf.ts');
      const gam = 'g.gam';
      await saveProject('X', 'X', gam, new Map([['note.txt', Uint8Array.of(1)]]));
      await deleteToShelf('X');
      // The same ID is saved again with different content, so restoring the older copy conflicts.
      await saveProject('X', 'X', gam, new Map([['note.txt', Uint8Array.of(2)]]));
      await bringBack('X');
      const stillShelved = !!(await browserShelf.get('X'));
      await deleteToShelf('X');
      const rows = await listDeleted(browserShelf, 0);
      const older = rows.find((r) => r.id !== 'X');
      const newer = rows.find((r) => r.id === 'X');
      const back = older && (await bringBack(older.id));
      const restored = older && (await loadRecord(older.id));
      return { stillShelved, names: rows.map((r) => r.name).sort(), hasNewer: !!newer, back: back?.name, byte: restored?.files['note.txt']?.[0] };
    })()`);
    expect(result).toEqual({ stillShelved: true, names: ['X', 'X (restored)'], hasNewer: true, back: 'X (restored)', byte: 1 });
  } finally {
    await close();
  }
});
