// Real Chromium quota failures and replacement rollback after a successful FLAGS.BAK put.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { beforeAll, expect, it } from 'vitest';

declare global {
  interface Window {
    flagsQuota: typeof import('./flags') & typeof import('./flagsBackup') & typeof import('../dos/cDriveStore') & typeof import('../../achievements/store');
  }
}

let script: string;
beforeAll(async () => {
  const bundle = await build({
    stdin: {
      contents: `export * from './src/retro/hacks/flags'; export * from './src/retro/hacks/flagsBackup';
        export * from './src/retro/dos/cDriveStore'; export * from './src/achievements/store';`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    globalName: 'flagsQuota',
    conditions: ['gamemaker-source'],
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': '{"DEV":false}' },
  });
  script = bundle.outputFiles[0].text;
});

it.each([
  { command: 'SET BILL 1', args: ['SET', 'BILL', '1'] },
  { command: 'CLEAR BILL', args: ['CLEAR', 'BILL'] },
  { command: 'RESET BILL', args: ['RESET', 'BILL'] },
  { command: 'RESET ALL', args: ['RESET', 'ALL'] },
  { command: '/BACKUP', args: ['/BACKUP'] },
  { command: '/BACKUP /FORCE', args: ['/BACKUP', '/FORCE'] },
])('keeps progress and backup state when $command hits a transaction abort after request success', async ({ args }) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>FLAGS quota test</title>' }));
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: script });
    const previous = await page.evaluate(async (force) => {
      const api = window.flagsQuota;
      await api.idbCDrive.load();
      await api.loadAchievements();
      await api.readBak();
      if (force) await api.writeBak(await api.makeBak(5));
      localStorage.setItem('gm-hint-phone-bill', '120000');
      localStorage.setItem('gm-reg-mail', 'x'.repeat(2 * 1024 * 1024));
      return api.readBak();
    }, args.includes('/FORCE'));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: 'http://127.0.0.1', quotaSize: 16 * 1024 });
    const result = await page.evaluate(async (args) => {
      const api = window.flagsQuota;
      const events: string[] = [];
      const errors: (DOMException | null)[] = [];
      const force = args.includes('/FORCE');
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called via .apply(this, values) below
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...values) {
        const req = put.apply(this, values);
        if (values[1] === 'FLAGSBAK') {
          const tx = this.transaction;
          req.addEventListener('success', () => {
            events.push('request success');
            // Chromium may reserve quota for an existing database. Abort a replacement
            // explicitly to exercise real rollback independently of that reservation.
            if (force) tx.abort();
          });
          tx.addEventListener('abort', () => {
            events.push(`transaction abort: ${tx.error?.name ?? 'AbortError'}`);
            errors.push(tx.error);
          });
        }
        return req;
      };
      const lines: string[] = [];
      try {
        // A retry must not use a phantom backup published by the first aborted save.
        for (let attempt = 0; attempt < 2; attempt++) await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, args);
        // The store must propagate the actual transaction DOMException to its caller.
        let sameError = false;
        try {
          await api.idbRecord<string>('FLAGSBAK').save(localStorage.getItem('gm-reg-mail')!);
        } catch (error) {
          sameError = error instanceof DOMException && (force ? error.name === 'AbortError' : error === errors.at(-1));
        }
        return {
          events,
          sameError,
          output: lines.join(''),
          bill: localStorage.getItem('gm-hint-phone-bill'),
          mailLength: localStorage.getItem('gm-reg-mail')?.length,
          cached: await api.readBak(),
          nodes: (await api.flagsBakNodes()).map((node) => node.name),
          stored: (await api.idbRecord<string>('FLAGSBAK').load()) ?? null,
        };
      } finally {
        IDBObjectStore.prototype.put = put;
      }
    }, args);
    await page.reload();
    await page.addScriptTag({ content: script });
    const reloaded = await page.evaluate(async () => ({ bill: localStorage.getItem('gm-hint-phone-bill'), backup: await window.flagsQuota.readBak() }));
    const errorName = args.includes('/FORCE') ? 'AbortError' : 'QuotaExceededError';
    expect(result.events).toEqual(Array.from({ length: 3 }, () => ['request success', `transaction abort: ${errorName}`]).flat());
    expect(result.sameError).toBe(true);
    expect(result.bill).toBe('120000');
    expect(result.mailLength).toBe(2 * 1024 * 1024);
    expect(result.cached).toBe(previous);
    expect(result.stored).toBe(previous);
    expect(result.nodes).toEqual(previous ? ['FLAGS.BAK'] : []);
    expect(result.output.match(/Error writing FLAGS\.BAK\. Nothing was changed\./g)).toHaveLength(2);
    expect(result.output).not.toMatch(/Kept FLAGS\.BAK|Done\.|Saved C:/);
    expect(reloaded).toEqual({ bill: '120000', backup: previous });
  } finally {
    await browser.close();
  }
});
