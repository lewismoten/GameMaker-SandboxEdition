// Real linked-game readers and dialogs: Cancel during inflation or external-file decoding ends checking.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, type Page } from 'playwright-core';
import { expect, it } from 'vitest';
import { insideGame } from '../export/insideGame';
import { encodeGame, fillPage, GAME_MARK, readSinglePage, decodeGame } from '../export/singlePage';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';

declare const linked: Pick<typeof import('./start'), 'runLinkIn'> &
  Pick<typeof import('../export/insideRead'), 'readExternalDom'> &
  Pick<typeof import('./unpack'), 'unpackGame'> &
  Pick<typeof import('@lewismoten/gamemaker-sandbox-archives/zip'), 'createZip'> &
  Pick<typeof import('@lewismoten/gamemaker-sandbox-archives/pack'), 'encodePack'> &
  Pick<typeof import('../export/singlePage'), 'encodeGame' | 'scriptJson' | 'toBase64'> &
  Pick<typeof import('@lewismoten/gamemaker-sandbox-engine/formats/game'), 'newGame' | 'serializeGame'>;
declare const probe: {
  started: boolean;
  inflated: number;
  release?: () => void;
  done?: boolean;
  result?: unknown;
  dialogs: string[];
  cancelConnected?: boolean;
  cancelFired?: boolean;
};

const test = it.extend<{ page: Page }>({
  page: async ({ task: _task }, use) => {
    const bundle = await build({
      stdin: {
        contents: `export { runLinkIn } from './src/linkIn/start';
          export { readExternalDom } from './src/export/insideRead';
          export { unpackGame } from './src/linkIn/unpack';
          export { createZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
          export { encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
          export { encodeGame, scriptJson, toBase64 } from './src/export/singlePage';
          export { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';`,
        resolveDir: process.cwd(),
      },
      conditions: ['gamemaker-source'],
      define: { 'import.meta.env.DEV': 'false' },
      outfile: 'linked.js',
      bundle: true,
      write: false,
      globalName: 'linked',
      format: 'iife',
    });
    const server = createServer((_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>Linked game test</title>');
    });
    let port = 6100;
    for (; port < 6200; port++) {
      try {
        await new Promise<void>((resolve, reject) => {
          server.once('error', reject);
          server.listen(port, '127.0.0.1', resolve);
        });
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE' || port === 6199) throw error;
      } finally {
        server.removeAllListeners('error');
      }
    }
    try {
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${port}/`);
        for (const file of bundle.outputFiles) {
          if (file.path.endsWith('.css')) await page.addStyleTag({ content: file.text });
          else await page.addScriptTag({ content: file.text });
        }
        await use(page);
      } finally {
        await browser.close();
      }
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  },
});

test('preserves literal DOS entity examples through the DOM, synchronous and linked page readers', async ({ page }) => {
  const line = 'Write &lt; and &#x41; literally.\r\n';
  const screens: [string, Uint8Array][] = [
    ['short.txt', new TextEncoder().encode(line)],
    ['long.txt', new TextEncoder().encode('A'.repeat(4096 - 'Write &'.length) + line)],
  ];
  const files: [string, Uint8Array][] = [['game.gam', serializeGame(newGame('Entities'))], ...screens];
  const inside = insideGame(files, { title: 'Entities' });
  const game = await encodeGame({ id: 'entities', title: 'Entities', gam: 'game.gam' }, files, inside.external);
  const html = fillPage(GAME_MARK, game, { inside: inside.html });
  const dom = await page.evaluate(
    ({ html, ext }) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const bytes = linked.readExternalDom(
        doc,
        ext.map(([, id]) => id),
      );
      return ext.map(([, id]) => Array.from(bytes.get(id)!));
    },
    { html, ext: inside.external },
  );
  expect(dom).toEqual(screens.map(([, bytes]) => Array.from(bytes)));
  expect(await decodeGame(readSinglePage(html)!)).toEqual(files);
  const imported = await page.evaluate(async (html) => {
    const game = await linked.unpackGame([['game.html', new TextEncoder().encode(html)]], { signal: new AbortController().signal });
    return ['short.txt', 'long.txt'].map((name) => Array.from(game.files.get(name)!));
  }, html);
  expect(imported).toEqual(dom);
});

test.for([3 * 1024 * 1024, 32 * 1024])('cancels version 2 HTML with %i-byte external images before reading the remaining files', async (size, { page }) => {
  const result = await page.evaluate(async (size) => {
    const image = new Uint8Array(size).fill(255);
    const gam = linked.serializeGame(linked.newGame('Cancel test'));
    const ext: [string, string, number][] = [0, 1, 2].map((i) => [`image${i}.gif`, `gm-f-${i}`, image.length]);
    const game = {
      v: 2,
      id: 'external-cancel',
      title: 'Cancel test',
      gam: 'game.gam',
      enc: 'raw',
      files: [['game.gam', gam.length]],
      data: linked.toBase64(gam),
      ext: [...ext, ['screen.txt', 'gm-f-text', 6]],
    };
    const base64 = linked.toBase64(image);
    const html =
      `<!doctype html><script id="gm-game" type="application/json">${linked.scriptJson(game)}</script>` +
      ext.map(([, id]) => `<img id="${id}" src="data:image/gif;base64,${base64}">`).join('') +
      '<pre id="gm-f-text" data-gm-code="cp437" data-gm-eol="crlf" data-gm-eof="1">\n&lt;&amp;Ç\n</pre>';
    const bytes = new TextEncoder().encode(html);
    // Prove the whole version 2 fixture reads correctly with an active signal before canceling a second read.
    const valid = await linked.unpackGame([['game.html', bytes]], { signal: new AbortController().signal });
    const intact = ext.every(([name]) => {
      const got = valid.files.get(name);
      return got?.length === size && got.every((b) => b === 255);
    });
    const text = Array.from(valid.files.get('screen.txt')!);
    const abort = new AbortController();
    const nativeAtob = window.atob.bind(window);
    let decoded = 0;
    let largestSlice = 0;
    window.atob = (value) => {
      const binary = nativeAtob(value);
      decoded += binary.length;
      largestSlice = Math.max(largestSlice, value.length);
      return binary;
    };
    const timer = setTimeout(() => abort.abort(), 0);
    try {
      await linked.unpackGame([['game.html', bytes]], { signal: abort.signal });
      return { intact, text, decoded, largestSlice, error: 'completed' };
    } catch (error) {
      return { intact, text, decoded, largestSlice, error: (error as Error).name };
    } finally {
      clearTimeout(timer);
      window.atob = nativeAtob;
    }
  }, size);
  expect(result.intact).toBe(true);
  expect(result.text).toEqual([60, 38, 128, 13, 10, 26]);
  expect(result.error).toBe('AbortError');
  expect(result.decoded).toBeGreaterThan(0);
  // Large images stop within their first file; small images stop before the second file.
  expect(result.decoded).toBeLessThanOrEqual(Math.min(size, (1024 * 1024 * 3) / 4));
  expect(result.largestSlice).toBeLessThanOrEqual(1024 * 1024);
});

test('honors a queued Cancel when a single external image is the last element in version 2 HTML', async ({ page }) => {
  const image = Array.from(await readFile('../games/boss-phases/disk/story.gif'));
  expect(image.length).toBeLessThan(32 * 1024);
  const intact = await page.evaluate(async (image) => {
    const gam = linked.serializeGame(linked.newGame('Cancel test'));
    const game = {
      v: 2,
      id: 'last-image-cancel',
      title: 'Cancel test',
      gam: 'game.gam',
      enc: 'raw',
      files: [['game.gam', gam.length]],
      data: linked.toBase64(gam),
      ext: [['image.gif', 'gm-f-image', image.length]],
    };
    const html =
      `<!doctype html><script id="gm-game" type="application/json">${linked.scriptJson(game)}</script>` +
      `<p>Cancel test</p><img id="gm-f-image" src="data:image/gif;base64,${linked.toBase64(new Uint8Array(image))}">`;
    const bytes = new TextEncoder().encode(html);
    const valid = await linked.unpackGame([['game.html', bytes]], { signal: new AbortController().signal });
    Object.assign(window, { probe: { started: false, inflated: 0, dialogs: [] } });
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (node instanceof HTMLDialogElement) probe.dialogs.push(node.querySelector('h2')?.textContent ?? '');
        }
      const status = document.querySelector('[role="status"]');
      if (!probe.started && status?.textContent === 'Checking the game…') {
        probe.started = true;
        const cancel = status.closest('dialog')!.querySelector<HTMLButtonElement>('button')!;
        // Use a browser task, as a real click cannot run during the reader's microtasks.
        setTimeout(() => {
          probe.cancelConnected = cancel.isConnected;
          cancel.click();
          probe.cancelFired = true;
        }, 0);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    window.fetch = async () => new Response(bytes as BodyInit);
    void linked.runLinkIn({ kind: 'open', url: 'https://files.example/game.html', mode: 'play' }, 'web').then((result) => {
      probe.result = result;
      probe.done = true;
    });
    return Array.from(valid.files.get('image.gif')!);
  }, image);
  expect(intact).toEqual(image);
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  await page.waitForFunction(() => probe.cancelFired);
  expect(await page.evaluate(() => probe.cancelConnected)).toBe(true);
  await page.waitForFunction(() => probe.done);
  expect(await page.evaluate(() => probe.result)).toBeUndefined();
  expect(await page.evaluate(() => probe.dialogs)).toEqual(['Download a game from another site?', 'Opening a game']);
  expect(await page.getByRole('dialog').count()).toBe(0);
});

test.for([
  [1, 1],
  [31, 1],
  [32, 1],
  [1, 61_440],
])('honors a queued Cancel after %i final text screens of %i characters in version 2 HTML', async ([count, length], { page }) => {
  const intact = await page.evaluate(
    async ({ count, length }) => {
      const gam = linked.serializeGame(linked.newGame('Cancel test'));
      const ext: [string, string, number][] = Array.from({ length: count }, (_, i) => [`screen${i}.txt`, `gm-f-${i}`, length]);
      const game = {
        v: 2,
        id: 'last-text-cancel',
        title: 'Cancel test',
        gam: 'game.gam',
        enc: 'raw',
        files: [['game.gam', gam.length]],
        data: linked.toBase64(gam),
        ext,
      };
      // Tiny screens use one budget unit each; 61,440 ASCII characters use 31 of the 32 units.
      const html =
        `<!doctype html><script id="gm-game" type="application/json">${linked.scriptJson(game)}</script>` +
        ext.map(([, id]) => `<pre id="${id}" data-gm-code="cp437" data-gm-eol="lf">\n${'A'.repeat(length)}</pre>`).join('');
      const bytes = new TextEncoder().encode(html);
      const valid = await linked.unpackGame([['game.html', bytes]], { signal: new AbortController().signal });
      Object.assign(window, { probe: { started: false, inflated: 0, dialogs: [] } });
      new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes) {
            if (node instanceof HTMLDialogElement) probe.dialogs.push(node.querySelector('h2')?.textContent ?? '');
          }
        const status = document.querySelector('[role="status"]');
        if (!probe.started && status?.textContent === 'Checking the game…') {
          probe.started = true;
          const cancel = status.closest('dialog')!.querySelector<HTMLButtonElement>('button')!;
          // Queue a real task so the reader must yield before it can service this click.
          setTimeout(() => {
            probe.cancelConnected = cancel.isConnected;
            cancel.click();
            probe.cancelFired = true;
          }, 0);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
      window.fetch = async () => new Response(bytes as BodyInit);
      void linked.runLinkIn({ kind: 'open', url: 'https://files.example/game.html', mode: 'play' }, 'web').then((result) => {
        probe.result = result;
        probe.done = true;
      });
      return ext.every(([name]) => {
        const got = valid.files.get(name);
        return got?.length === length && got.every((b) => b === 65);
      });
    },
    { count, length },
  );
  expect(intact).toBe(true);
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  await page.waitForFunction(() => probe.cancelFired);
  expect(await page.evaluate(() => probe.cancelConnected)).toBe(true);
  await page.waitForFunction(() => probe.done);
  expect(await page.evaluate(() => probe.result)).toBeUndefined();
  expect(await page.evaluate(() => probe.dialogs)).toEqual(['Download a game from another site?', 'Opening a game']);
  expect(await page.getByRole('dialog').count()).toBe(0);
});

test.for(['zip', 'gmpak', 'html'] as const)('cancels %s after inflation starts without showing consent or an error', async (format, { page }) => {
  await page.evaluate(async (format) => {
    const files: [string, Uint8Array][] = [
      ['large.fli', new Uint8Array(16 * 1024 * 1024)],
      ['game.gam', linked.serializeGame(linked.newGame('Cancel test'))],
    ];
    let bytes: Uint8Array;
    if (format === 'zip') bytes = await linked.createZip(files.map(([name, data]) => ({ name, data })));
    else if (format === 'gmpak') {
      bytes = new Uint8Array(
        await new Response(new Blob([linked.encodePack(files) as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(),
      );
    } else {
      const game = await linked.encodeGame({ id: 'cancel', title: 'Cancel test', gam: 'game.gam' }, files);
      bytes = new TextEncoder().encode(`<!doctype html><script id="gm-game" type="application/json">${linked.scriptJson(game)}</script>`);
    }
    // Prove the fixture is valid before instrumenting its second read.
    await linked.unpackGame([[`game.${format}`, bytes]]);
    Object.assign(window, { probe: { started: false, inflated: 0, dialogs: [] } });
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (node instanceof HTMLDialogElement) probe.dialogs.push(node.querySelector('h2')?.textContent ?? '');
        }
    }).observe(document.body, { childList: true });
    const Native = DecompressionStream;
    window.DecompressionStream = class {
      readonly readable: ReadableStream<Uint8Array<ArrayBuffer>>;
      readonly writable: WritableStream<BufferSource>;
      constructor(format: CompressionFormat) {
        const stream = new Native(format);
        this.writable = stream.writable;
        this.readable = stream.readable.pipeThrough(
          new TransformStream({
            async transform(chunk: Uint8Array<ArrayBuffer>, controller) {
              probe.inflated += chunk.length;
              if (!probe.started) {
                probe.started = true;
                // Hold real inflated output until the test has clicked the real Cancel button.
                await new Promise<void>((resolve) => {
                  probe.release = resolve;
                });
              }
              controller.enqueue(chunk);
            },
          }),
        );
      }
    };
    window.fetch = async () => new Response(bytes as BodyInit);
    void linked.runLinkIn({ kind: 'open', url: `https://files.example/game.${format}`, mode: 'play' }, 'web').then((result) => {
      probe.result = result;
      probe.done = true;
    });
  }, format);
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  await page.waitForFunction(() => probe.started);
  const checking = page.getByRole('dialog', { name: 'Opening a game', exact: true });
  expect(await checking.getByRole('status').innerText()).toBe('Checking the game…');
  await checking.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.evaluate(() => probe.release?.());
  await page.waitForFunction(() => probe.done);
  expect(await page.evaluate(() => probe.result)).toBeUndefined();
  expect(await page.evaluate(() => probe.inflated)).toBeLessThan(16 * 1024 * 1024);
  expect(await page.evaluate(() => probe.dialogs)).toEqual(['Download a game from another site?', 'Opening a game']);
  expect(await page.getByRole('dialog').count()).toBe(0);
});
