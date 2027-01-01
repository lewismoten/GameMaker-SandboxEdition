// Quick open text excerpts retain BIOS glyph pixels at their displayed size.
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

const axeSource = readFileSync('../node_modules/axe-core/axe.min.js', 'utf8');

it('shows a short word at one CSS pixel per source pixel on desktop and phone', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { quickOpen } from './quickOpen';
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { textPicture } from '../widgets/textPicture';
        const palette = new Uint8Array(768);
        palette.set([50, 10, 50], 3);
        const files = new GameFiles([
          ['test.gam', serializeGame(newGame('Test'))],
          ['test.pal', palette],
          ['word.txt', new TextEncoder().encode('HELLO')],
          ['slides.lst', new TextEncoder().encode('word.txt\\r\\n')],
        ]);
        const project = new Project('preview-test', 'Test', 'test.gam', files);
        window.expectedText = Array.from(textPicture(files.get('word.txt'), 1));
        void quickOpen(project);
      `,
    },
    loader: { '.css': 'empty' },
    bundle: true,
    format: 'esm',
    write: false,
  });
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      for (const theme of ['light', 'dark']) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        try {
          await page.setContent(`<html lang="en" data-theme="${theme}"><head><title>Preview test</title></head><body></body></html>`);
          for (const file of ['editor.css', 'dialogsPhone.css', 'quickOpen.css']) {
            await page.addStyleTag({ content: readFileSync(`src/editor/shell/${file}`, 'utf8') });
          }
          await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
          await page.locator('.qo-item canvas').first().waitFor();
          for (const file of ['word.txt', 'slides.lst']) {
            const canvas = page
              .locator('.qo-item')
              .filter({ has: page.locator('.qo-name', { hasText: file }) })
              .locator('canvas');
            const picture = await canvas.evaluate((element: HTMLCanvasElement) => {
              const rect = element.getBoundingClientRect();
              const pixels = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data;
              const expected = (window as unknown as { expectedText: number[] }).expectedText;
              let mismatches = 0;
              let ink = 0;
              for (let y = 0; y < 8; y++)
                for (let x = 0; x < 40; x++) {
                  const at = (y * element.width + x) * 4;
                  const drawn = pixels[at] + pixels[at + 1] + pixels[at + 2] > 0;
                  if (drawn) ink++;
                  if (drawn !== Boolean(expected[(40 + y) * 320 + 40 + x])) mismatches++;
                }
              return { width: element.width, height: element.height, shownWidth: rect.width, shownHeight: rect.height, mismatches, ink };
            });
            expect(picture).toEqual({ width: 44, height: 30, shownWidth: 44, shownHeight: 30, mismatches: 0, ink: 134 });
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await page.addScriptTag({ content: axeSource });
          expect(
            await page.evaluate(async () =>
              (
                await (window as unknown as { axe: { run: (c: Element) => Promise<{ violations: { id: string }[] }> } }).axe.run(
                  document.querySelector('dialog')!,
                )
              ).violations.map((v) => v.id),
            ),
          ).toEqual([]);
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
});

it('closes, choosing nothing, when the address moves to another page', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { quickOpen } from './quickOpen';
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        const files = new GameFiles([['test.gam', serializeGame(newGame('Test'))]]);
        window.chosen = 'pending';
        void quickOpen(new Project('away-test', 'Test', 'test.gam', files)).then((f) => (window.chosen = f ?? 'nothing'));
      `,
    },
    loader: { '.css': 'empty' },
    bundle: true,
    format: 'esm',
    write: false,
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<html lang="en"><head><title>Away test</title></head><body></body></html>');
    await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
    await page.locator('dialog[open] .qo-input').waitFor();
    await page.evaluate(() => (location.hash = '#/p/look:other'));
    await page.waitForFunction(() => (window as unknown as { chosen: string }).chosen !== 'pending');
    expect(await page.evaluate(() => (window as unknown as { chosen: string }).chosen)).toBe('nothing');
    expect(await page.locator('dialog').count()).toBe(0);
  } finally {
    await browser.close();
  }
});

it('skips unused counts and visits a shared list once per search that displays slot counts', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { quickOpen } from './quickOpen';
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { ADVTYPE, emptyScene, newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { serializeSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
        const game = newGame('Test');
        for (let i = 0; i < 48; i++) {
          const scene = emptyScene(ADVTYPE);
          scene.desc = 'Meadow';
          scene.files[9] = 'intro.lst';
          game.scenes.push(scene);
        }
        const entries = Array.from({ length: 2000 }, (_, i) => ({ name: 'p' + i + '.gif' }));
        const files = new GameFiles([
          ['test.gam', serializeGame(game)],
          ['intro.lst', serializeSlideList(entries)],
          ['p1999.gif', new Uint8Array()],
        ]);
        let reads = 0;
        const get = files.get.bind(files);
        files.get = (name) => {
          if (name === 'intro.lst') reads++;
          return get(name);
        };
        void quickOpen(new Project('shared', 'Test', 'test.gam', files));
        window.listReads = () => reads;
      `,
    },
    loader: { '.css': 'empty' },
    bundle: true,
    format: 'esm',
    write: false,
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<html lang="en"><head><title>Quick open counts</title></head><body></body></html>');
    await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
    const input = page.locator('.qo-input');
    const search = (query: string) =>
      input.evaluate((element: HTMLInputElement, q) => {
        const { listReads } = window as unknown as { listReads: () => number };
        const before = listReads();
        let gifLookups = 0;
        // Count GIF lookups during this input event, before asynchronous thumbnail callbacks can read files.
        // eslint-disable-next-line @typescript-eslint/unbound-method -- the wrapper forwards the original Map as its receiver.
        const get = Map.prototype.get;
        Map.prototype.get = function (key) {
          if (typeof key === 'string' && key.endsWith('.gif')) gifLookups++;
          return get.call(this, key);
        };
        try {
          element.value = q;
          element.dispatchEvent(new Event('input'));
        } finally {
          Map.prototype.get = get;
        }
        return { reads: listReads() - before, gifLookups, notes: [...document.querySelectorAll('.qo-note')].map((row) => row.textContent) };
      }, query);

    expect(await search('zzzz')).toEqual({ reads: 0, gifLookups: 0, notes: [] });
    expect(await search('test.gam')).toEqual({ reads: 0, gifLookups: 0, notes: ['The game'] });
    expect(await search('meadow')).toEqual({ reads: 0, gifLookups: 0, notes: ['Used by Meadow'] });
    const match = await search('p1999');
    expect(match.reads).toBe(1);
    expect(match.notes).toEqual(['In 48 scene slots']);
    expect(match.gifLookups).toBeLessThanOrEqual(2000 + 1); // One list traversal and one row lookup.
  } finally {
    await browser.close();
  }
}, 30_000);
