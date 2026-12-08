// An achievement put can succeed before its transaction aborts: FLAGS must report the rollback.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { beforeAll, expect, it } from 'vitest';

declare global {
  interface Window {
    flagsRestoreAbort: typeof import('./flags') &
      typeof import('./flagsBackup') &
      typeof import('../../achievements/store') &
      typeof import('../../project/storage');
  }
}

let script: string;
beforeAll(async () => {
  const bundle = await build({
    stdin: {
      contents: `export * from './src/retro/hacks/flags'; export * from './src/retro/hacks/flagsBackup';
        export * from './src/achievements/store'; export * from './src/project/storage';`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    globalName: 'flagsRestoreAbort',
    conditions: ['gamemaker-source'],
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': '{"DEV":false}' },
  });
  script = bundle.outputFiles[0].text;
});

it('reports an aborted achievement restore, keeps live progress across reload, and persists a successful retry', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>FLAGS restore abort test</title>' }),
    );
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: script });
    const saved = { unlocked: { 'desk-achieve': 11 }, progress: { 'heart-all': { n: 2, of: 24 } }, sets: { played: ['example'] } };
    const live = { unlocked: { 'desk-power': 22 }, progress: {}, sets: {} };
    const backup = await page.evaluate(
      async ({ saved, live }) => {
        const api = window.flagsRestoreAbort;
        await api.replaceAchievements(saved);
        const backup = await api.makeBak(5);
        await api.writeBak(backup);
        await api.replaceAchievements(live);
        // Restore must still attempt later sections when achievements fail.
        localStorage.setItem('gm-courier', '{"got":["since-backup"]}');
        return backup;
      },
      { saved, live },
    );
    const failed = await page.evaluate(async () => {
      const api = window.flagsRestoreAbort;
      const events: string[] = [];
      const changed = () => events.push('achievements changed');
      window.addEventListener(api.ACHIEVEMENTS_CHANGED, changed);
      // eslint-disable-next-line @typescript-eslint/unbound-method -- invoked with its object store below
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...values) {
        const request = put.apply(this, values);
        if (this.name === 'saves' && values[1] === api.SAVE_ID) {
          const tx = this.transaction;
          request.addEventListener('success', () => {
            events.push('request success');
            tx.abort();
          });
          tx.addEventListener('abort', () => events.push('transaction abort'));
        }
        return request;
      };
      const lines: string[] = [];
      try {
        // A rejected restore must not poison the queue used by the next attempt.
        for (let attempt = 0; attempt < 2; attempt++) await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['/RESTORE']);
        return {
          output: lines.join(''),
          events,
          current: await api.loadAchievements(),
          stored: api.parseRecord((await api.readSaveData(api.SAVE_ID))[api.FILE]),
          backup: await api.readBak(),
          courier: localStorage.getItem('gm-courier'),
        };
      } finally {
        IDBObjectStore.prototype.put = put;
        window.removeEventListener(api.ACHIEVEMENTS_CHANGED, changed);
      }
    });
    await page.reload();
    await page.addScriptTag({ content: script });
    const reloaded = await page.evaluate(async () => ({
      current: await window.flagsRestoreAbort.loadAchievements(),
      backup: await window.flagsRestoreAbort.readBak(),
    }));
    const retry = await page.evaluate(async () => {
      const api = window.flagsRestoreAbort;
      const lines: string[] = [];
      await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['/RESTORE']);
      return { output: lines.join(''), current: await api.loadAchievements(), backup: await api.readBak() };
    });
    await page.reload();
    await page.addScriptTag({ content: script });
    const persisted = await page.evaluate(() => window.flagsRestoreAbort.loadAchievements());

    expect.soft(failed.events).toEqual(['request success', 'transaction abort', 'request success', 'transaction abort']);
    expect.soft(failed.output).toContain('Restore incomplete. Some data could not be saved.');
    expect.soft(failed.output).toContain('FLAGS.BAK was kept. Free some space and try FLAGS /RESTORE again.');
    expect.soft(failed.output).not.toContain('Restored from FLAGS.BAK');
    expect.soft(failed.current).toEqual(live);
    expect(failed.stored).toEqual(live);
    expect(failed.backup).toBe(backup);
    expect(failed.courier).toBeNull();
    expect(reloaded).toEqual({ current: live, backup });
    expect(retry.output).toContain('Restored from FLAGS.BAK');
    expect(retry.output).not.toContain('Restore incomplete');
    expect(retry.current).toEqual(saved);
    expect(retry.backup).toBe(backup);
    expect(persisted).toEqual(saved);
  } finally {
    await browser.close();
  }
});
