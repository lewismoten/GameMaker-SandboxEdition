// Two same-origin tabs share FLAGS.BAK in IndexedDB and the restored progress in localStorage.
import { build } from 'esbuild';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { beforeAll, expect, it } from 'vitest';

declare global {
  interface Window {
    flagsBackupTest: typeof import('./flagsBackup') &
      Pick<typeof import('../bbs/ratio'), 'account' | 'updateAccount' | 'BBS_ACCOUNT_KEY'> & {
        command(args: string[]): Promise<string>;
        dosCommand(line: string): Promise<string>;
      };
    backupRace: { release: boolean; queued: boolean };
  }
}

let script: string;
beforeAll(async () => {
  const bundle = await build({
    stdin: {
      resolveDir: 'src/retro/hacks',
      contents: `export * from './flagsBackup';
        export { account, updateAccount, BBS_ACCOUNT_KEY } from '../bbs/ratio';
        import { runFlags } from './flags';
        import { Shell } from '../dos/shell';
        import { FileSystem, liveFolder } from '../dos/vfs';
        import { flagsBakNodes } from './flagsBackup';
        const fs = new FileSystem();
        fs.addDrive({ letter: 'C', label: 'TEST', free: 0, root: async () => [liveFolder('DOS', flagsBakNodes)] });
        export async function dosCommand(line) {
          const lines = [];
          const shell = new Shell({ screen: { print: line => lines.push(line) }, fs });
          await shell.execute(line);
          await shell.execute('VER');
          return lines.join('');
        }
        export async function command(args) {
          const lines = [];
          await runFlags({ screen: { print: line => lines.push(line) } }, args);
          return lines.join('');
        }`,
    },
    bundle: true,
    write: false,
    globalName: 'flagsBackupTest',
    define: { 'import.meta.env.DEV': 'false' },
    loader: { '.css': 'empty' },
  });
  script = bundle.outputFiles[0].text;
});

async function tab(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto('http://127.0.0.1/');
  await page.addScriptTag({ content: script });
  return page;
}

async function withTabs(check: (a: Page, b: Page) => Promise<void>): Promise<void> {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.route('http://127.0.0.1/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>FLAGS backup test</title>' }));
    await check(await tab(context), await tab(context));
  } finally {
    await browser.close();
  }
}

const command = (page: Page, args: string[]) => page.evaluate((args) => window.flagsBackupTest.command(args), args);
const bill = (page: Page, value: string) => page.evaluate((value) => localStorage.setItem('gm-hint-phone-bill', value), value);
const savedBill = (page: Page) =>
  page.evaluate(async () => window.flagsBackupTest.parseBak(await window.flagsBackupTest.readBak())?.local['gm-hint-phone-bill']);
async function reload(page: Page): Promise<void> {
  await page.reload();
  await page.addScriptTag({ content: script });
}

it.each([7, null])('uses the restored caller for the next BBS call in another tab (backed-up calls: %s)', async (calls) => {
  await withTabs(async (a, b) => {
    if (calls !== null) await a.evaluate((calls) => window.flagsBackupTest.updateAccount((a) => ({ ...a, calls })), calls);
    expect(await command(a, ['/BACKUP'])).toContain('Saved C:');
    await a.evaluate(() => window.flagsBackupTest.updateAccount((a) => ({ ...a, calls: 12 })));
    await expect.poll(() => b.evaluate(() => window.flagsBackupTest.account().calls)).toBe(12);

    expect(await command(a, ['/RESTORE'])).toContain('Restored from FLAGS.BAK');
    await b.waitForFunction((calls) => {
      const raw = localStorage.getItem(window.flagsBackupTest.BBS_ACCOUNT_KEY);
      return raw === null ? calls === null : JSON.parse(raw).calls === calls;
    }, calls);
    const next = await b.evaluate(() => window.flagsBackupTest.updateAccount((a) => ({ ...a, calls: a.calls + 1 })));
    expect(next.calls).toBe((calls ?? 0) + 1);
    await expect.poll(() => a.evaluate(() => localStorage.getItem(window.flagsBackupTest.BBS_ACCOUNT_KEY))).toBe(JSON.stringify(next));
    expect(await a.evaluate(() => window.flagsBackupTest.account())).toEqual(next);
  });
});

it('refuses a backup created by another tab after DIR saw no file', async () => {
  await withTabs(async (a, b) => {
    await bill(a, '120000');
    expect(await a.evaluate(() => window.flagsBackupTest.flagsBakNodes())).toEqual([]);
    expect(await command(b, ['SET', 'BILL', '1'])).toContain('Kept FLAGS.BAK first');
    expect(await command(a, ['/BACKUP'])).toContain('FLAGS.BAK already exists');
    await reload(a);
    expect(await savedBill(a)).toBe('120000');
    expect(await command(a, ['/RESTORE'])).toContain('Restored from FLAGS.BAK');
    expect(await a.evaluate(() => localStorage.getItem('gm-hint-phone-bill'))).toBe('120000');
  });
});

it('commits exactly one first-time backup across two connections', async () => {
  await withTabs(async (a, b) => {
    await bill(a, '120000');
    await Promise.all([a, b].map((page) => page.evaluate(() => window.flagsBackupTest.readBak())));
    await a.evaluate(() => {
      Date.now = () => 10;
    });
    await b.evaluate(() => {
      Date.now = () => 20;
    });
    // Hold the store until both commands queue their checks. Separate readonly checks followed
    // by writes would both see absence here; one read/write transaction must serialize them.
    await a.evaluate(async () => {
      window.backupRace = { release: false, queued: false };
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gamemaker-desk', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('cdrive', 'readwrite');
          tx.oncomplete = tx.onabort = () => open.result.close();
          const store = tx.objectStore('cdrive');
          const hold = () => {
            store.get('FLAGSBAK').onsuccess = () => {
              resolve();
              if (!window.backupRace.release) hold();
            };
          };
          hold();
        };
      });
    });
    for (const page of [a, b])
      await page.evaluate(() => {
        window.backupRace ??= { release: false, queued: false };
        // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its receiver below
        const transaction = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function (names, mode, options) {
          if (this.name === 'gamemaker-desk') window.backupRace.queued = true;
          return transaction.call(this, typeof names === 'string' ? names : Array.from(names), mode, options);
        };
      });
    const pending = Promise.all([command(a, ['/BACKUP']), command(b, ['/BACKUP'])]);
    try {
      await Promise.all([a, b].map((page) => page.waitForFunction(() => window.backupRace.queued, undefined, { polling: 10 })));
    } finally {
      await a.evaluate(() => {
        window.backupRace.release = true;
      });
    }
    const output = await pending;
    expect(output.filter((text) => text.includes('Saved C:'))).toHaveLength(1);
    expect(output.filter((text) => text.includes('FLAGS.BAK already exists'))).toHaveLength(1);
    await reload(a);
    const at = await a.evaluate(async () => window.flagsBackupTest.parseBak(await window.flagsBackupTest.readBak())?.at);
    expect(at).toBe(output[0].includes('Saved C:') ? 10 : 20);
  });
});

it('takes a new automatic backup after another tab deletes the old file', async () => {
  await withTabs(async (a, b) => {
    await bill(a, '120000');
    await command(a, ['/BACKUP']);
    await b.evaluate(() => window.flagsBackupTest.readBak());
    await a.evaluate(async () => (await window.flagsBackupTest.flagsBakNodes())[0].remove!());
    await bill(a, '60000');
    expect(await command(b, ['CLEAR', 'BILL'])).toContain('Kept FLAGS.BAK first');
    await reload(b);
    expect(await savedBill(b)).toBe('60000');
    await command(b, ['/RESTORE']);
    expect(await b.evaluate(() => localStorage.getItem('gm-hint-phone-bill'))).toBe('60000');
  });
});

it('treats a committed empty-string deletion marker as absent on a cold backup', async () => {
  await withTabs(async (a, b) => {
    await command(a, ['/BACKUP']);
    await a.evaluate(async () => (await window.flagsBackupTest.flagsBakNodes())[0].remove!());
    await bill(a, '60000');
    expect(await b.evaluate(() => window.flagsBackupTest.flagsBakNodes())).toEqual([]);
    expect(await command(b, ['/BACKUP'])).toContain('Saved C:');
    await reload(a);
    expect(await savedBill(a)).toBe('60000');
  });
});

it('lists and restores the current backup after another tab replaces or deletes it', async () => {
  await withTabs(async (a, b) => {
    await bill(a, '120000');
    await command(a, ['/BACKUP']);
    await b.evaluate(() => window.flagsBackupTest.flagsBakNodes());
    await bill(a, '60000');
    await command(a, ['/BACKUP', '/FORCE']);
    await bill(a, '1');
    await command(b, ['/RESTORE']);
    expect(await b.evaluate(() => localStorage.getItem('gm-hint-phone-bill'))).toBe('60000');
    await a.evaluate(() => window.flagsBackupTest.writeBak(null));
    expect(await b.evaluate(() => window.flagsBackupTest.flagsBakNodes())).toEqual([]);
    expect(await command(b, ['/RESTORE'])).toContain('No usable FLAGS.BAK');
  });
});

it.each([['/BACKUP'], ['/BACKUP', '/FORCE'], ['CLEAR', 'BILL'], ['/RESTORE'], []].map((args) => ({ args })))(
  'stops $args after a failed first read of an existing backup',
  async ({ args }) => {
    await withTabs(async (a, b) => {
      await bill(a, '120000');
      await command(a, ['/BACKUP']);
      await bill(a, '60000');
      await b.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/unbound-method -- restored and called by IndexedDB with its receiver
        const get = IDBObjectStore.prototype.get;
        IDBObjectStore.prototype.get = function (key) {
          if (key === 'FLAGSBAK') {
            IDBObjectStore.prototype.get = get;
            throw new DOMException('Injected transient read failure', 'UnknownError');
          }
          return get.call(this, key);
        };
      });
      const output = await command(b, args);
      expect(output).toContain('Error reading FLAGS.BAK. Nothing was changed. Try again.');
      expect(output).not.toMatch(/Saved C:|Kept FLAGS.BAK|Done\.|Restored from|No FLAGS.BAK yet/);
      expect(await b.evaluate(() => localStorage.getItem('gm-hint-phone-bill'))).toBe('60000');
      await reload(a);
      expect(await savedBill(a)).toBe('120000');
      // A transient failure must not poison subsequent reads or create permission to overwrite.
      expect(await command(b, ['/BACKUP'])).toContain('FLAGS.BAK already exists');
    });
  },
);

it.each([['/BACKUP'], ['CLEAR', 'BILL']].map((args) => ({ args })))(
  'does not report a committed backup for $args when its transaction aborts after put succeeds',
  async ({ args }) => {
    await withTabs(async (a, b) => {
      await bill(a, '120000');
      await b.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its receiver below
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...args) {
          const request = put.apply(this, args);
          if (args[1] === 'FLAGSBAK') request.addEventListener('success', () => this.transaction.abort());
          return request;
        };
      });
      const output = await command(b, args);
      expect(output).toContain('Error writing FLAGS.BAK. Nothing was changed.');
      expect(output).not.toMatch(/Saved C:|Kept FLAGS.BAK|Done\./);
      expect(await b.evaluate(() => localStorage.getItem('gm-hint-phone-bill'))).toBe('120000');
      await reload(a);
      expect(await a.evaluate(() => window.flagsBackupTest.readBak())).toBeNull();
    });
  },
);

it.each(['DIR C:\\DOS', 'TYPE C:\\DOS\\FLAGS.BAK'])('reports a failed current read during %s and accepts the next DOS command', async (line) => {
  await withTabs(async (a, b) => {
    await command(a, ['/BACKUP']);
    await b.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- restored and called with its receiver below
      const get = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (key) {
        if (key === 'FLAGSBAK') {
          IDBObjectStore.prototype.get = get;
          throw new DOMException('Injected transient read failure', 'UnknownError');
        }
        return get.call(this, key);
      };
    });
    const output = await b.evaluate((line) => window.flagsBackupTest.dosCommand(line), line);
    expect(output).toContain('Error reading FLAGS.BAK. Nothing was changed. Try again.');
    expect(output).toContain('DOS Version 6.22');
  });
});
