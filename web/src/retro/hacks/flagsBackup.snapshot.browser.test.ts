// Snapshot inputs must be readable before FLAGS writes a backup or changes real progress.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { beforeAll, expect, it } from 'vitest';

declare global {
  interface Window {
    flagsSnapshot: typeof import('./flags') &
      typeof import('./flagsBackup') &
      typeof import('../bbs/ratio') &
      typeof import('../../achievements/store') &
      typeof import('../../project/storage');
  }
}

let script: string;
beforeAll(async () => {
  const bundle = await build({
    stdin: {
      contents: `export * from './src/retro/hacks/flags'; export * from './src/retro/hacks/flagsBackup';
        export * from './src/achievements/store'; export * from './src/project/storage'; export * from './src/retro/bbs/ratio';`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    globalName: 'flagsSnapshot',
    conditions: ['gamemaker-source'],
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': '{"DEV":false}' },
  });
  script = bundle.outputFiles[0].text;
});

it.each([true, false])('round-trips the BBS caller file through FLAGS RESET BBS and reload (visit active: %s)', async (active) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const origin = 'http://127.0.0.1:6158';
    await page.route(origin + '/', (route) => route.fulfill({ contentType: 'text/html', body: '<title>FLAGS caller test</title>' }));
    await page.goto(origin);
    await page.addScriptTag({ content: script });
    const reset = await page.evaluate(async (active) => {
      const api = window.flagsSnapshot;
      const key = 'gm-bbs-sandbox-user';
      if (active) {
        // eslint-disable-next-line @typescript-eslint/unbound-method -- forwarded with its storage receiver
        const setItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (name, value) {
          if (this === localStorage && name === key) throw new DOMException('Caller file is full', 'QuotaExceededError');
          setItem.call(this, name, value);
        };
        try {
          for (let call = 0; call < 7; call++) api.updateAccount((a) => ({ ...a, calls: a.calls + 1 }));
          api.updateAccount((a) => api.recordDownload(a, 2048, false));
        } finally {
          Storage.prototype.setItem = setItem;
        }
      }
      const before = active ? api.account() : null;
      const stored = localStorage.getItem(key);
      const lines: string[] = [];
      await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['RESET', 'BBS']);
      return { before, stored, output: lines.join(''), snapshot: api.parseBak(await api.readBak())?.local[key] };
    }, active);
    await page.reload();
    await page.addScriptTag({ content: script });
    const restored = await page.evaluate(async () => {
      const api = window.flagsSnapshot;
      const lines: string[] = [];
      // Leave a different caller in memory to verify /RESTORE replaces the live copy too.
      api.updateAccount((a) => ({ ...a, calls: 1 }));
      await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['/RESTORE']);
      return { output: lines.join(''), caller: api.account(), stored: localStorage.getItem('gm-bbs-sandbox-user') };
    });
    expect(reset.stored).toBeNull();
    expect(reset.output).toContain('Kept FLAGS.BAK first');
    expect(reset.output).toContain('Done.');
    expect(restored.output).toContain('Restored from FLAGS.BAK');
    if (active) {
      expect(reset.before).toMatchObject({ calls: 7, dlFiles: 1, dlBytes: 2048, counted: 1 });
      expect.soft(restored.caller).toEqual(reset.before);
      expect.soft(restored.stored).toBe(JSON.stringify(reset.before));
      expect(reset.snapshot).toBe(JSON.stringify(reset.before));
    } else {
      expect(reset.snapshot).toBeUndefined();
      expect(restored.stored).toBeNull();
      expect(restored.caller.calls).toBe(0);
    }
  } finally {
    await browser.close();
  }
});

it('keeps the live BBS caller when FLAGS /RESTORE cannot save it, then restores on retry', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const origin = 'http://127.0.0.1:6158';
    await page.route(origin + '/', (route) => route.fulfill({ contentType: 'text/html', body: '<title>FLAGS caller test</title>' }));
    await page.goto(origin);
    await page.addScriptTag({ content: script });
    const result = await page.evaluate(async () => {
      const api = window.flagsSnapshot;
      const key = api.BBS_ACCOUNT_KEY;
      const restore = async () => {
        const lines: string[] = [];
        await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['/RESTORE']);
        return { output: lines.join(''), caller: api.account(), snapshot: api.accountSnapshot(), stored: localStorage.getItem(key) };
      };
      // eslint-disable-next-line @typescript-eslint/unbound-method -- forwarded with its storage receiver
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (this === localStorage && name === key) throw new DOMException('Caller file is full', 'QuotaExceededError');
        setItem.call(this, name, value);
      };
      let failed;
      let saved;
      let live;
      try {
        saved = api.updateAccount((a) => ({ ...a, calls: 7 }));
        await api.runFlags({ screen: { print: () => {} } } as never, ['/BACKUP', '/FORCE']);
        live = api.updateAccount((a) => ({ ...a, calls: 8 }));
        failed = await restore();
      } finally {
        Storage.prototype.setItem = setItem;
      }
      return { saved, live, failed, retry: await restore() };
    });
    expect(result.failed.output).toContain('Restore incomplete. Some data could not be saved.');
    expect(result.failed.stored).toBeNull();
    expect.soft(result.failed.caller).toEqual(result.live);
    expect.soft(result.failed.snapshot).toBe(JSON.stringify(result.live));
    expect(result.retry.output).toContain('Restored from FLAGS.BAK');
    expect(result.retry.caller).toEqual(result.saved);
    expect(result.retry.snapshot).toBe(JSON.stringify(result.saved));
    expect(result.retry.stored).toBe(JSON.stringify(result.saved));
  } finally {
    await browser.close();
  }
});

const cases = ['bill', 'achievements', 'both', 'courier'].flatMap((fault) =>
  [
    { command: 'CLEAR BILL', args: ['CLEAR', 'BILL'] },
    { command: '/BACKUP', args: ['/BACKUP'] },
    { command: '/BACKUP /FORCE', args: ['/BACKUP', '/FORCE'] },
  ].map((command) => ({ ...command, fault, warm: false })),
);
cases.push({ command: 'CLEAR BILL (cached badges)', args: ['CLEAR', 'BILL'], fault: 'achievements', warm: true });

it.each(cases)('refuses $command after an unreadable $fault snapshot input, then safely restores on retry', async ({ args, fault, warm }) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>FLAGS snapshot test</title>' }));
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: script });
    const previous = await page.evaluate(
      async ({ force, warm }) => {
        const api = window.flagsSnapshot;
        localStorage.setItem('gm-hint-phone-bill', '120000');
        localStorage.setItem('gm-courier', '{"got":["test-letter"]}');
        // Persist through the public storage API, without warming the achievement loader.
        await api.replaceSaveData(api.SAVE_ID, {
          [api.FILE]: new TextEncoder().encode(JSON.stringify({ unlocked: { 'desk-achieve': 77 }, progress: {}, sets: {} })),
        });
        if (warm) await api.loadAchievements();
        if (force) await api.writeBak(await api.makeBak(5));
        return api.readBak();
      },
      { force: args.includes('/FORCE'), warm },
    );
    const failed = await page.evaluate(
      async ({ args, fault }) => {
        const api = window.flagsSnapshot;
        const failedKeys: string[] = [];
        const pending = new Set(
          fault === 'both' ? ['gm-hint-phone-bill', api.SAVE_ID] : [fault === 'bill' ? 'gm-hint-phone-bill' : fault === 'courier' ? 'gm-courier' : api.SAVE_ID],
        );
        // Patch real browser reads, so the production public loaders handle the failure.
        // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its receiver below
        const getItem = Storage.prototype.getItem;
        // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its receiver below
        const get = IDBObjectStore.prototype.get;
        Storage.prototype.getItem = function (key) {
          if (this === localStorage && pending.delete(key)) {
            failedKeys.push(key);
            throw new DOMException('Injected snapshot read failure', 'SecurityError');
          }
          return getItem.call(this, key);
        };
        IDBObjectStore.prototype.get = function (key) {
          if (this.name === 'saves' && key === api.SAVE_ID && pending.delete(api.SAVE_ID)) {
            failedKeys.push(api.SAVE_ID);
            throw new DOMException('Injected achievement read failure', 'UnknownError');
          }
          return get.call(this, key);
        };
        const lines: string[] = [];
        try {
          await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, args);
        } finally {
          Storage.prototype.getItem = getItem;
          IDBObjectStore.prototype.get = get;
        }
        // An independent public storage read must still see the original persisted badge.
        const persisted = api.parseRecord((await api.loadSaveData(api.SAVE_ID))[api.FILE]);
        return {
          output: lines.join(''),
          failedKeys,
          bill: localStorage.getItem('gm-hint-phone-bill'),
          courier: localStorage.getItem('gm-courier'),
          badge: persisted.unlocked['desk-achieve'],
          backup: await api.readBak(),
        };
      },
      { args, fault },
    );
    // Finish the retry and restore even on RED, exposing the original destructive restore.
    const recovered = await page.evaluate(async () => {
      const api = window.flagsSnapshot;
      const lines: string[] = [];
      const host = { screen: { print: (line: string) => lines.push(line) } } as never;
      await api.runFlags(host, ['CLEAR', 'BILL']);
      await api.replaceAchievements({ unlocked: {}, progress: {}, sets: {} });
      return { output: lines.join(''), backup: await api.readBak() };
    });
    await page.reload();
    await page.addScriptTag({ content: script });
    const restored = await page.evaluate(async () => {
      const api = window.flagsSnapshot;
      const lines: string[] = [];
      await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['/RESTORE']);
      return {
        output: lines.join(''),
        bill: localStorage.getItem('gm-hint-phone-bill'),
        badge: api.parseRecord((await api.loadSaveData(api.SAVE_ID))[api.FILE]).unlocked['desk-achieve'],
        backup: await api.readBak(),
      };
    });
    expect.soft(failed.failedKeys.length).toBeGreaterThan(0);
    expect.soft(failed.output).toMatch(/Error .*FLAGS\.BAK.*Nothing was changed/);
    expect.soft(failed.output).not.toMatch(/Kept FLAGS\.BAK|Done\.|Saved C:/);
    expect.soft(failed.bill).toBe('120000');
    expect.soft(failed.courier).toBe('{"got":["test-letter"]}');
    expect.soft(failed.badge).toBe(77);
    expect.soft(failed.backup).toBe(previous);
    expect.soft(recovered.output).toContain('Done.');
    expect.soft(restored.output).toContain('Restored from FLAGS.BAK');
    expect.soft(restored.bill).toBe('120000');
    expect.soft(restored.badge).toBe(77);
    expect.soft(restored.backup).toBe(recovered.backup);
  } finally {
    await browser.close();
  }
});

it.each([false, true])('backs up safely when the persisted achievement record is absent: %s, despite a cached fallback', async (absent) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>FLAGS cached snapshot test</title>' }),
    );
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: script });
    const result = await page.evaluate(async (absent) => {
      const api = window.flagsSnapshot;
      await api.replaceSaveData(
        api.SAVE_ID,
        absent
          ? {}
          : {
              [api.FILE]: new TextEncoder().encode(JSON.stringify({ unlocked: { 'desk-achieve': 77 }, progress: {}, sets: {} })),
            },
      );
      // The real forgiving loader caches empty data after one failed underlying read.
      // eslint-disable-next-line @typescript-eslint/unbound-method -- restored and called with its receiver below
      const get = IDBObjectStore.prototype.get;
      let failures = 0;
      IDBObjectStore.prototype.get = function (key) {
        if (this.name === 'saves' && key === api.SAVE_ID) {
          failures++;
          throw new DOMException('Injected cached fallback', 'UnknownError');
        }
        return get.call(this, key);
      };
      let cached;
      try {
        cached = await api.loadAchievements();
      } finally {
        IDBObjectStore.prototype.get = get;
      }
      const persisted = api.parseRecord((await api.loadSaveData(api.SAVE_ID))[api.FILE]);
      const lines: string[] = [];
      await api.runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['CLEAR', 'BILL']);
      const backup = api.parseBak(await api.readBak());
      return { failures, cached, persisted, backup, output: lines.join('') };
    }, absent);
    expect(result.failures).toBe(1);
    expect(result.cached.unlocked).toEqual({});
    expect(result.persisted.unlocked).toEqual(absent ? {} : { 'desk-achieve': 77 });
    expect(result.backup?.ach.unlocked).toEqual(result.persisted.unlocked);
    expect(result.backup?.local['gm-hint-phone-bill']).toBeUndefined();
    expect(result.output).toContain('Kept FLAGS.BAK first');
    expect(result.output).toContain('Done.');
  } finally {
    await browser.close();
  }
});
