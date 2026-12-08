// Real IndexedDB commits and request-success/transaction-abort rollback for both C: save APIs.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { beforeAll, expect, it } from 'vitest';

declare global {
  interface Window {
    cDriveTest: typeof import('./cDriveStore');
  }
}

let script: string;
beforeAll(async () => {
  const bundle = await build({ entryPoints: ['src/retro/dos/cDriveStore.ts'], bundle: true, write: false, globalName: 'cDriveTest' });
  script = bundle.outputFiles[0].text;
});

it.each(['drive', 'record'] as const)('commits %s saves and rejects an abort after request success without replacing the previous value', async (kind) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>C: save test</title>' }));
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: script });
    const result = await page.evaluate(async (kind) => {
      const api = window.cDriveTest;
      const store = kind === 'drive' ? api.idbCDrive : api.idbRecord<import('./cDriveStore').CDriveState>('test');
      const previous = { ids: [], deleted: [], dirs: [['IMAGES', 1] as [string, number]] };
      await store.save(previous);
      const committed = await store.load();
      const events: string[] = [];
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called via .apply(this, values) below
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...values) {
        const req = put.apply(this, values);
        req.addEventListener('success', () => {
          events.push('request success');
          this.transaction.abort();
        });
        this.transaction.addEventListener('abort', () => events.push('transaction abort'));
        return req;
      };
      let errorName: string | undefined;
      try {
        await store.save({ ids: [], deleted: [], dirs: [] });
      } catch (error) {
        if (error instanceof DOMException) errorName = error.name;
      } finally {
        IDBObjectStore.prototype.put = put;
      }
      return { previous, committed, events, errorName, stored: await store.load() };
    }, kind);
    expect(result.events).toEqual(['request success', 'transaction abort']);
    expect(result.committed).toEqual(result.previous);
    expect(result.stored).toEqual(result.previous);
    expect(result.errorName).toBe('AbortError');
  } finally {
    await browser.close();
  }
});
