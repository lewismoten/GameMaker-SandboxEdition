// Real linked-game readers and dialogs: Cancel during inflation must end checking silently.
import { build } from 'esbuild';
import { chromium, type Page } from 'playwright-core';
import { expect, it } from 'vitest';

declare const linked: Pick<typeof import('./start'), 'runLinkIn'> &
  Pick<typeof import('./unpack'), 'unpackGame'> &
  Pick<typeof import('@lewismoten/gamemaker-sandbox-archives/zip'), 'createZip'> &
  Pick<typeof import('@lewismoten/gamemaker-sandbox-archives/pack'), 'encodePack'> &
  Pick<typeof import('../export/singlePage'), 'encodeGame' | 'scriptJson'> &
  Pick<typeof import('@lewismoten/gamemaker-sandbox-engine/formats/game'), 'newGame' | 'serializeGame'>;
declare const probe: { started: boolean; inflated: number; release?: () => void; done?: boolean; result?: unknown; dialogs: string[] };

const test = it.extend<{ page: Page }>({
  page: async ({ task: _task }, use) => {
    const bundle = await build({
      stdin: {
        contents: `export { runLinkIn } from './src/linkIn/start';
          export { unpackGame } from './src/linkIn/unpack';
          export { createZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
          export { encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
          export { encodeGame, scriptJson } from './src/export/singlePage';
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
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.route('https://linked.example/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Linked game test</title>' }),
      );
      await page.goto('https://linked.example/');
      for (const file of bundle.outputFiles) {
        if (file.path.endsWith('.css')) await page.addStyleTag({ content: file.text });
        else await page.addScriptTag({ content: file.text });
      }
      await use(page);
    } finally {
      await browser.close();
    }
  },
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
