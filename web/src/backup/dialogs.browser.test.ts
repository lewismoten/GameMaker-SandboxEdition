// Exercise the backup dialogs with real browser storage, file selection and downloads.
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium, type Browser, type Locator, type Page } from 'playwright-core';
import { beforeAll, expect, it } from 'vitest';
import { makeBackup, readBackup, snapshot } from './file';
import { emptyWorld } from './world';

let script: string;
beforeAll(async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `export { openDataBackup } from './src/backup/openDataBackup';
        export { noteChickenScene } from './src/chicken/chickenStory';
        export { chickenNow } from './src/chicken/chickenState';
        export { secretsRevealed } from './src/project/secretGames';`,
    },
    bundle: true,
    write: false,
    globalName: 'backupTest',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false }) },
  });
  script = bundle.outputFiles[0].text;
});

async function freshPage(browser: Browser) {
  // browser.newPage() gives each page its own storage context.
  const page = await browser.newPage();
  const url = 'http://localhost/';
  await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Backup test</title>' }));
  await page.goto(url);
  await page.addScriptTag({ content: script });
  expect(await page.evaluate('backupTest.secretsRevealed()')).toBe(0);
  return page;
}

async function openBackup(page: Page) {
  await page.evaluate('void backupTest.openDataBackup()');
  const dialog = page.getByRole('dialog', { name: 'Back up or restore' });
  await dialog.waitFor();
  return dialog;
}

async function chooseFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Restore from a file…' }).click()]);
  await picker.setFiles(file);
  const dialog = page.getByRole('dialog', { name: 'Restore from a backup' });
  await dialog.waitFor();
  return dialog;
}

/** The prefs row's checkbox and choice, its details button and the safety backup checkbox. */
function restoreOptions(dialog: Locator) {
  return [
    dialog.locator('#restore-prefs'),
    dialog.locator('#restore-prefs-mode'),
    dialog.locator('[aria-controls="restore-prefs-details"]'),
    dialog.getByLabel('First download a backup of everything here now'),
  ];
}

async function restore(page: Page, dialog: Locator) {
  await dialog.getByLabel('First download a backup of everything here now').uncheck();
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
  const result = page.getByRole('dialog', { name: 'Restored', exact: true });
  await result.waitFor();
  return result;
}

it('keeps the submitted Merge when the selector changes during the safety backup', async () => {
  const browser = await chromium.launch();
  try {
    const page = await freshPage(browser);
    await page.evaluate(() => {
      localStorage.setItem('gm-theme', 'dark');
      localStorage.setItem('gm-read-size', 'large');
    });
    const world = emptyWorld();
    world.local['gm-theme'] = 'light';
    const file = await makeBackup(await snapshot(world), ['prefs']);
    await openBackup(page);
    const dialog = await chooseFile(page, { name: file.name, buffer: Buffer.from(file.bytes), mimeType: 'application/zip' });

    // Hold the safety backup's first IndexedDB read until the new selection reaches the dialog.
    const read = await page.evaluateHandle(() => {
      const databases = indexedDB.databases.bind(indexedDB);
      const pending: { resume?: () => void } = {};
      indexedDB.databases = async () => {
        indexedDB.databases = databases;
        await new Promise<void>((resolve) => (pending.resume = resolve));
        return databases();
      };
      return pending;
    });
    const mode = dialog.getByLabel('For every part');
    const submit = dialog.getByRole('button', { name: 'Restore', exact: true });
    expect(await mode.inputValue()).toBe('merge');
    await submit.click();
    await page.waitForFunction((pending) => !!pending.resume, read);
    // Every choice is locked while the restore runs, so no pick can be made then.
    const locked = await Promise.all([submit, mode, ...restoreOptions(dialog)].map((c) => c.isDisabled()));
    // A change event sent by script still can't reach the submitted choices.
    await mode.evaluate((s: HTMLSelectElement) => {
      s.value = 'replace';
      s.dispatchEvent(new Event('change'));
    });
    await read.evaluate((pending) => pending.resume!());

    await page.getByRole('dialog', { name: 'Restored', exact: true }).waitFor();
    expect(await page.evaluate(() => [localStorage.getItem('gm-theme'), localStorage.getItem('gm-read-size')])).toEqual(['dark', 'large']);
    expect(locked).toEqual(locked.map(() => true));
  } finally {
    await browser.close();
  }
});

it('unlocks the choices when a restore fails', async () => {
  const browser = await chromium.launch();
  try {
    const page = await freshPage(browser);
    const world = emptyWorld();
    world.local['gm-theme'] = 'light';
    const file = await makeBackup(await snapshot(world), ['prefs']);
    await openBackup(page);
    const dialog = await chooseFile(page, { name: file.name, buffer: Buffer.from(file.bytes), mimeType: 'application/zip' });

    // Hold the safety backup's first IndexedDB read; once it goes on, writing the settings fails.
    const read = await page.evaluateHandle(() => {
      const databases = indexedDB.databases.bind(indexedDB);
      const pending: { resume?: () => void } = {};
      indexedDB.databases = async () => {
        indexedDB.databases = databases;
        await new Promise<void>((resolve) => (pending.resume = resolve));
        Storage.prototype.setItem = () => {
          throw new Error('storage is full');
        };
        return databases();
      };
      return pending;
    });
    const controls = [dialog.getByLabel('For every part'), ...restoreOptions(dialog)];
    await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
    await page.waitForFunction((pending) => !!pending.resume, read);
    const locked = await Promise.all(controls.map((c) => c.isDisabled()));
    await read.evaluate((pending) => pending.resume!());

    await dialog.getByText('Nothing more was changed').waitFor();
    expect(locked).toEqual(locked.map(() => true));
    expect(await Promise.all(controls.map((c) => c.isEnabled()))).toEqual(controls.map(() => true));
    // locking the pressed Restore dropped focus to the page; the failure hands it back
    expect(await dialog.getByRole('button', { name: 'Restore', exact: true }).evaluate((b) => b === document.activeElement)).toBe(true);
  } finally {
    await browser.close();
  }
});

it('downloads and restores chicken story progress with zero eggs found', async () => {
  const browser = await chromium.launch();
  try {
    const source = await freshPage(browser);
    await source.evaluate("backupTest.noteChickenScene('tuneup', 'The Rain Delay')");
    const dialog = await openBackup(source);
    const eggs = dialog.getByRole('checkbox', { name: 'Eggs', exact: true });
    expect(await eggs.isChecked()).toBe(true);
    expect(await dialog.getByText('0 eggs found', { exact: true }).isVisible()).toBe(true);
    await dialog.getByRole('button', { name: 'Nothing' }).click();
    expect(await eggs.isChecked()).toBe(false);
    await dialog.getByRole('button', { name: 'Everything' }).click();
    expect(await eggs.isChecked()).toBe(true);
    const [download] = await Promise.all([source.waitForEvent('download'), dialog.getByRole('button', { name: 'Download backup' }).click()]);
    const name = download.suggestedFilename();
    expect(name).toMatch(/\.gmbackup$/);
    const buffer = await readFile(await download.path());
    const backup = await readBackup(buffer);
    expect(backup.manifest.sections.find((s) => s.id === 'eggs')).toMatchObject({ items: 0 });
    expect(backup.payloads.eggs).toEqual({ local: { 'gm-chicken': 'lady' }, inSaves: [] });

    const target = await freshPage(browser);
    expect(await target.evaluate('backupTest.chickenNow()')).toBe('sir');
    await openBackup(target);
    await restore(target, await chooseFile(target, { name, buffer, mimeType: 'application/zip' }));
    expect(await target.evaluate('backupTest.chickenNow()')).toBe('lady');
  } finally {
    await browser.close();
  }
});

// Match the old wording without putting either private phrase in a fixture or a failure report.
const legacyTitle = 'Legacy section title';
function expectPublic(text: string) {
  expect(/\b(?:bonus|rotten)\s+eggs?\b/i.test(text) || text.includes(legacyTitle)).toBe(false);
}

async function checkDialog(dialog: Locator) {
  expectPublic((await dialog.textContent()) ?? '');
  expectPublic(await dialog.ariaSnapshot());
  const attributes = await dialog
    .locator('[title], [aria-label]')
    .evaluateAll((els) => els.flatMap((el) => [el.getAttribute('title'), el.getAttribute('aria-label')]));
  for (const value of attributes) if (value) expectPublic(value);
}

it('keeps collection details private throughout export and restore while the gates are closed', async () => {
  const browser = await chromium.launch();
  try {
    const page = await freshPage(browser);
    const dialog = await openBackup(page);
    await dialog.locator('[aria-controls="backup-eggs-about"]').click();
    await checkDialog(dialog);

    const world = emptyWorld();
    world.local['gm-chicken'] = 'lady';
    const sections = await snapshot(world);
    const eggs = sections.find((s) => s.id === 'eggs')!;
    expectPublic(eggs.title);
    expectPublic(eggs.description);
    // A known section from an older file must use today's title in every restore surface.
    eggs.title = legacyTitle;
    const file = await makeBackup(sections, ['eggs']);
    const preview = await chooseFile(page, { name: file.name, buffer: Buffer.from(file.bytes), mimeType: 'application/zip' });
    await preview.locator('[aria-controls="restore-eggs-details"]').click();
    await checkDialog(preview);
    const result = await restore(page, preview);
    expect(await result.getByText('Felt eggs (merged)', { exact: true }).isVisible()).toBe(true);
    await checkDialog(result);
  } finally {
    await browser.close();
  }
});
