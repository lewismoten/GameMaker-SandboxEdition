// Real IndexedDB: bulk deletion reads metadata only and Undo reads each requested record once.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

declare global {
  interface Window {
    shelf: typeof import('./recentlyDeleted');
  }
}

it.each([false, true])('avoids full-record scans with an existing v1 shelf: %s', async (legacy) => {
  const script = await build({
    entryPoints: ['src/project/recentlyDeleted.ts'],
    bundle: true,
    write: false,
    globalName: 'shelf',
    define: { 'import.meta.env.DEV': 'false' },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Shelf test</title>' }));
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: script.outputFiles[0].text });
    const result = await page.evaluate(async (legacy) => {
      const { browserShelf, KEEP_MS, keepDeleted, listDeleted, restoreDeleted, emptyDeleted } = window.shelf;
      const record = (id: string) => ({ id, name: `Game ${id}`, gam: 'A.GAM', updated: 123, files: { 'A.GAM': new Uint8Array(1024) } });
      const now = Date.now();
      if (legacy) {
        await new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('gamemaker-recently-deleted', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('deleted', { keyPath: 'id' });
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('deleted', 'readwrite');
            for (const [id, deletedAt] of [
              ['old', now - KEEP_MS],
              ['kept', now - 1],
            ] as const) {
              tx.objectStore('deleted').put({ id, name: `Game ${id}`, record: record(id), bytes: 1024, deletedAt, imported: true, batch: 'original' });
            }
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onabort = () => reject(tx.error);
          };
        });
        const migrated = await listDeleted(browserShelf, 0, now);
        if (await browserShelf.get('old')) throw new Error('Expiry left the old file bytes behind');
        if (migrated.map((g) => g.id).join() !== 'kept') throw new Error('Migration lost a kept game or retained an expired one');
      }
      let fullScans = 0;
      let directReads = 0;
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called via .apply(this, args) below
      const getAll = IDBObjectStore.prototype.getAll;
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called via .apply(this, args) below
      const get = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.getAll = function (...args) {
        if (this.name === 'deleted') fullScans++;
        return getAll.apply(this, args);
      };
      IDBObjectStore.prototype.get = function (...args) {
        if (this.name === 'deleted') directReads++;
        return get.apply(this, args);
      };
      for (let i = 0; i < 100; i++) await keepDeleted(browserShelf, { id: String(i), record: record(String(i)), imported: true }, now);
      const listed = await listDeleted(browserShelf, 0, now);
      const scansAfterKeeping = fullScans;
      const metadataOnly = listed.every((g) => !('record' in g));
      const restored: string[] = [];
      for (let i = 0; i < 100; i++)
        await restoreDeleted(browserShelf, String(i), async (g) => {
          restored.push(g.record.id);
        });
      let migratedBytes: number[] | undefined;
      if (legacy)
        await restoreDeleted(browserShelf, 'kept', async (g) => {
          migratedBytes = [...g.record.files['A.GAM']];
          if (g.batch !== 'original') throw new Error('Migration lost the import batch');
        });
      await emptyDeleted(browserShelf);
      return { scansAfterKeeping, fullScans, directReads, metadataOnly, restored, migratedBytes, remaining: await listDeleted(browserShelf, 0, now) };
    }, legacy);
    expect(result.scansAfterKeeping).toBe(0);
    expect(result.fullScans).toBe(0);
    expect(result.directReads).toBe(100 + Number(legacy));
    expect(result.metadataOnly).toBe(true);
    expect(result.restored).toEqual(Array.from({ length: 100 }, (_, i) => String(i)));
    if (legacy) expect(result.migratedBytes).toEqual(Array<number>(1024).fill(0));
    expect(result.remaining).toEqual([]);
  } finally {
    await browser.close();
  }
});

it('rolls back both records and listing metadata when the shelf write aborts', async () => {
  const script = await build({
    entryPoints: ['src/project/recentlyDeleted.ts'],
    bundle: true,
    write: false,
    globalName: 'shelf',
    define: { 'import.meta.env.DEV': 'false' },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Shelf test</title>' }));
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: script.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      const { browserShelf, keepDeleted, listDeleted } = window.shelf;
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called via .apply(this, args) below
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const req = original.apply(this, args);
        if (this.name !== 'deleted') req.addEventListener('success', () => this.transaction.abort());
        return req;
      };
      let failed = false;
      try {
        await keepDeleted(browserShelf, { id: 'a', imported: false, record: { id: 'a', name: 'Game a', gam: 'A.GAM', files: {}, updated: 123 } });
      } catch {
        failed = true;
      } finally {
        IDBObjectStore.prototype.put = original;
      }
      return { failed, record: await browserShelf.get('a'), listed: await listDeleted(browserShelf, 0) };
    });
    expect(result.failed).toBe(true);
    expect(result.record).toBeUndefined();
    expect(result.listed).toEqual([]);
  } finally {
    await browser.close();
  }
});
