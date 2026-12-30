// Run the DOS commands against real IndexedDB, including a stale tab and one-shot read failures.
import { build } from 'esbuild';
import { chromium, type Page } from 'playwright-core';
import { beforeAll, expect, it } from 'vitest';
import type { RetroHost } from '../src/retro/host';
import type { PcExtrasState } from '../src/retro/hacks/pcExtras';

declare global {
  interface Window {
    repairTest: typeof import('../src/retro/hacks/roomFix') &
      typeof import('../src/retro/hacks/gmcrack') &
      typeof import('../src/retro/hacks/pcExtras') &
      typeof import('../src/retro/dos/cDriveStore') &
      typeof import('../src/fortKnox/store');
  }
}

let script: string;
beforeAll(async () => {
  const bundle = await build({
    stdin: {
      resolveDir: 'src',
      contents: `export * from './retro/hacks/roomFix'; export * from './retro/hacks/gmcrack';
        export * from './retro/hacks/pcExtras'; export * from './retro/dos/cDriveStore'; export * from './fortKnox/store';`,
    },
    bundle: true,
    write: false,
    globalName: 'repairTest',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env.DEV': 'false' },
  });
  script = bundle.outputFiles[0].text;
});

async function withTabs(check: (a: Page, b: Page) => Promise<void>) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.route('http://127.0.0.1/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Desk storage test</title>' }));
    const tab = async () => {
      const page = await context.newPage();
      await page.goto('http://127.0.0.1/');
      await page.addScriptTag({ content: script });
      return page;
    };
    await check(await tab(), await tab());
  } finally {
    await browser.close();
  }
}

async function failRead(page: Page, key: string) {
  await page.evaluate((key) => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- restore and call the original with its receiver
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (requested) {
      if (requested === key) {
        IDBObjectStore.prototype.get = get;
        throw new DOMException('Injected read failure', 'UnknownError');
      }
      return get.call(this, requested);
    };
  }, key);
}

function command(page: Page, program: 'runRoomFix' | 'runGmCrack', args: string[]) {
  return page.evaluate(
    async ({ program, args }) => {
      const lines: string[] = [];
      const host = { screen: { print: (line: string) => lines.push(line) } } as unknown as RetroHost;
      await window.repairTest[program](host, args);
      return lines.join('');
    },
    { program, args },
  );
}

it.each([['/SAFE'], ['/SAFE', '/FULL']].map((args) => ({ args })))('refuses ROOMFIX $args when the safe read fails', async ({ args }) => {
  await withTabs(async (a, b) => {
    const previous = { opened: true, spent: 10, treats: { bone: 2 } };
    await a.evaluate((safe) => window.repairTest.saveSafe(safe), previous);
    await failRead(b, 'site:scores');
    const output = await command(b, 'runRoomFix', args);
    const stored = await a.evaluate(() => window.repairTest.loadSafe());
    expect({ stored, output }).toEqual({ stored: previous, output: expect.stringMatching(/couldn't read the safe; nothing changed/i) });
    expect(output).not.toMatch(/locked|Done/);
    await command(b, 'runRoomFix', args);
    expect(await a.evaluate(() => window.repairTest.loadSafe())).toEqual(
      args.includes('/FULL') ? { opened: false, spent: 0, treats: {} } : { ...previous, opened: false },
    );
  });
});

const readExtras = (page: Page) => page.evaluate(() => window.repairTest.idbRecord<PcExtrasState>('EXTRAS').load());

it('keeps a marker written after the GMCRACK tab loaded', async () => {
  await withTabs(async (a, b) => {
    await b.evaluate(() => window.repairTest.pcExtras().ready);
    await a.evaluate(async () => {
      const pc = window.repairTest.pcExtras();
      await pc.ready;
      pc.setCracked('teddy', true);
      await pc.saved();
    });
    const previous = await readExtras(a);
    expect(previous?.cracked).toEqual([['teddy', expect.any(Number)]]);
    expect(await command(b, 'runGmCrack', ['/S', '7207'])).toContain('-> 7207');
    expect(await readExtras(a)).toEqual({ ...previous, serial: 7207 });
  });
});

it('refuses GMCRACK /S after a failed initial EXTRAS read', async () => {
  await withTabs(async (a, b) => {
    const previous: PcExtrasState = { cracked: [['teddy', 5]], question: 3 };
    await a.evaluate((value) => window.repairTest.idbRecord<PcExtrasState>('EXTRAS').save(value), previous);
    await failRead(b, 'EXTRAS');
    const output = await command(b, 'runGmCrack', ['/S', '7207']);
    expect({ stored: await readExtras(a), output }).toEqual({ stored: previous, output: expect.stringMatching(/couldn't read.*nothing changed/i) });
  });
});

it.each(['/K', '/R'])('runs read-only GMCRACK %s after a failed initial EXTRAS read', async (sw) => {
  await withTabs(async (a, b) => {
    const previous: PcExtrasState = { cracked: [['teddy', 5]], question: 3 };
    await a.evaluate((value) => window.repairTest.idbRecord<PcExtrasState>('EXTRAS').save(value), previous);
    await failRead(b, 'EXTRAS');
    const output = await command(b, 'runGmCrack', [sw, 'Teddy']);
    expect(output).toMatch(/Name: Teddy\nKey: {2}\d+ {3}\(serial \d+\)/);
    expect(output).not.toMatch(/couldn't|reload/i);
    expect(await b.evaluate(() => window.repairTest.pcExtras().readFailed)).toBe(true);
    expect(await readExtras(a)).toEqual(previous);
  });
});

it('keeps EXTRAS and accepts a retry after a failed transactional read', async () => {
  await withTabs(async (a, b) => {
    const previous: PcExtrasState = { reg: null, question: 3 };
    await a.evaluate((value) => window.repairTest.idbRecord<PcExtrasState>('EXTRAS').save(value), previous);
    await b.evaluate(() => window.repairTest.pcExtras().ready);
    await failRead(b, 'EXTRAS');
    expect(await command(b, 'runGmCrack', ['/S', '7207'])).toMatch(/couldn't save.*nothing changed/i);
    expect(await readExtras(a)).toEqual(previous);
    expect(await command(b, 'runGmCrack', ['/S', '7207'])).toContain('-> 7207');
    expect(await readExtras(a)).toEqual({ ...previous, serial: 7207 });
  });
});

it('keeps edits to different markers when two PC instances write together', async () => {
  await withTabs(async (a, b) => {
    const stored = await a.evaluate(async () => {
      const { idbRecord, PcExtras } = window.repairTest;
      const store = idbRecord<PcExtrasState>('EXTRAS');
      await store.save({ cracked: [['old', 1]] });
      const first = new PcExtras(store);
      const second = new PcExtras(store, () => 2);
      await Promise.all([first.ready, second.ready]);
      first.setCracked('old', false);
      second.setCracked('new', true);
      return Promise.all([first.saved(), second.saved()]);
    });
    expect(stored).toEqual([true, true]);
    expect(await readExtras(b)).toEqual({ cracked: [['new', 2]] });
  });
});
