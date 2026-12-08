// The one-page export keeps pictures and text screens as page content and rebuilds every game file from the
// page byte for byte; its schema.org data is valid; and its growth over the old export is reported.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AjvImport from 'ajv';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { GameFiles } from '../src/project/files';
import { exportSinglePage } from '../src/export/exportSinglePage';
import { decodeGame, readSinglePage, ABOUT_MARK, GAME_MARK, HEAD_MARK, TITLE_MARK } from '../src/export/singlePage';
import { gameFromPageHtml } from '../src/project/importPage';
import { bytesFromText, textFromBytes } from '../src/export/insideText';
import * as insideText from '../src/export/insideText';
import { readExternalHtml, readExternalHtmlAsync } from '../src/export/insideRead';

declare const insideReaders: Pick<typeof import('../src/export/insideRead'), 'readExternalDom'>;

const TEMPLATE = `<!doctype html><html lang="en"><head><title>${TITLE_MARK}</title>${HEAD_MARK}</head><body><div id="player">${ABOUT_MARK}</div>${GAME_MARK}<script>run()</script></body></html>`;
const GAMES = ['sandcast', 'goat', 'first-steps'] as const;
const root = new URL('../../games/', import.meta.url);
const have = (id: string) => existsSync(new URL(`${id}/disk/`, root));

function load(id: string): { files: GameFiles; gam: string } {
  const dir = new URL(`${id}/disk/`, root);
  const names = readdirSync(dir);
  const files = new GameFiles(names.map((n) => [n.toLowerCase(), new Uint8Array(readFileSync(new URL(n, dir)))] as [string, Uint8Array]));
  return { files, gam: files.names().find((n) => n.endsWith('.gam'))! };
}

const ABOUT = {
  title: 'Sample',
  author: 'Doc Leo',
  company: 'Sandbox Software',
  year: '1994',
  description: 'A sample game for the export test.',
  story: 'Once upon a time.\n\nThe end.',
  genre: 'Platform',
  website: 'https://example.com/sample',
  license: 'Shareware',
  credits: [{ role: 'Music', name: 'Pat' }],
};

// Each export is built once and shared by the tests that ask for the same one.
const exported = new Map<string, Promise<{ files: GameFiles; html: string; gam: string }>>();
function exportOne(id: string, about?: typeof ABOUT, previews?: boolean) {
  const key = `${id}|${about ? 'about' : '-'}|${previews}`;
  let made = exported.get(key);
  if (!made) {
    made = (async () => {
      const { files, gam } = load(id);
      vi.stubGlobal('fetch', async () => new Response(TEMPLATE));
      const { html } = await exportSinglePage(files, { title: `Game ${id}`, gam, appBase: 'http://localhost/', about, version: '1.2', previews });
      return { files, html, gam };
    })();
    exported.set(key, made);
  }
  return made;
}

/** Same bytes? Buffer.compare is far quicker than toEqual on tens of KB. */
const sameBytes = (a: Uint8Array | undefined, b: Uint8Array | undefined) => a !== undefined && b !== undefined && Buffer.compare(a, b) === 0;

describe('Inside this game', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('text round trips only when it is byte for byte', () => {
    const dos = Uint8Array.from([0x48, 0x69, 0x0d, 0x0a, 0xc9, 0xcd, 0xbb, 0x0d, 0x0a, 0x1a]);
    const t = textFromBytes(dos)!;
    expect(t.text).toBe('Hi\n╔═╗\n');
    expect(bytesFromText(t.text, t.layout)).toEqual(dos);
    expect(textFromBytes(Uint8Array.from([0x41, 0x0d, 0x42]))).toBeUndefined(); // a lone CR
    expect(textFromBytes(Uint8Array.from([0x41, 0x0d, 0x0a, 0x42, 0x0a]))).toBeUndefined(); // mixed line ends
    expect(textFromBytes(Uint8Array.from([0x41, 0x01]))).toBeUndefined(); // a control byte
  });

  const screen = (text: string, id = 0) => `<pre id="gm-f-${id}" data-gm-code="cp437" data-gm-eol="crlf" data-gm-eof="1">\n${text}</pre>`;
  const batchIds = Array.from({ length: 512 }, (_, i) => `gm-f-${i}`);

  it('reads exported literal entities as the original bytes in the DOM and both string readers', async () => {
    const bundle = await build({
      stdin: { contents: "export { readExternalDom } from './src/export/insideRead';", resolveDir: process.cwd() },
      bundle: true,
      write: false,
      globalName: 'insideReaders',
      format: 'iife',
    });
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      vi.stubGlobal('fetch', async () => new Response(TEMPLATE));
      // The exported ampersand is &#38; (five HTML characters). Split it at every
      // position around the decoder's 4096-character boundary, including the reported 4093 prefix.
      for (const prefix of [0, 4092, 4093, 4094, 4095, 4096]) {
        const original = new TextEncoder().encode('A'.repeat(prefix) + '&lt;');
        const files = new GameFiles([
          ['game.gam', serializeGame(newGame('Entities'))],
          ['screen.txt', original],
        ]);
        const { html } = await exportSinglePage(files, { title: 'Entities', gam: 'game.gam', appBase: 'http://localhost/' });
        const game = readSinglePage(html)!;
        const [, id, length] = game.ext!.find(([name]) => name === 'screen.txt')!;
        expect(length).toBe(original.length);
        expect(html).toContain('A'.repeat(prefix) + '&#38;lt;');
        const dom = Uint8Array.from(
          await page.evaluate(({ html, id }) => Array.from(insideReaders.readExternalDom(new DOMParser().parseFromString(html, 'text/html'), [id]).get(id)!), {
            html,
            id,
          }),
        );
        expect(sameBytes(dom, original), `DOM, prefix ${prefix}`).toBe(true);
        const sync = readExternalHtml(html, [id]).get(id);
        // A signal selects the chunked implementation; without one the async API uses the sync reader.
        const chunked = (await readExternalHtmlAsync(html, [id], new AbortController().signal)).get(id);
        for (const bytes of [sync, chunked]) {
          expect(sameBytes(bytes, original), `original bytes, prefix ${prefix}`).toBe(true);
          expect(sameBytes(bytes, dom), `DOM bytes, prefix ${prefix}`).toBe(true);
        }
        expect(sameBytes((await gameFromPageHtml(html))!.files.get('screen.txt'), original)).toBe(true);
      }
    } finally {
      await browser.close();
    }
  });

  it('interrupts a single large linked text screen before its bytes are encoded', async () => {
    const size = 4 * 1024 * 1024;
    const html = screen('A'.repeat(size));
    const abort = new AbortController();
    const encode = vi.spyOn(insideText, 'bytesFromText');
    const converted = () => encode.mock.results.reduce((total, result) => total + (result.value?.length ?? 0), 0);
    let bytesAtAbort = 0;
    const timer = setTimeout(() => {
      bytesAtAbort = converted();
      abort.abort();
    }, 0);
    try {
      await expect(readExternalHtmlAsync(html, ['gm-f-0'], abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
      expect(bytesAtAbort).toBeGreaterThan(0);
      expect(bytesAtAbort).toBeLessThan(size);
      expect(converted()).toBe(bytesAtAbort);
    } finally {
      clearTimeout(timer);
      encode.mockRestore();
    }
  });

  it('shares cancellation turns across 512 tiny screens and uses zero timers without a signal', async () => {
    const html = Array.from({ length: 512 }, (_, id) => screen('A', id)).join('');
    const expected = readExternalHtml(html, batchIds);
    expect(expected.size).toBe(512);
    const timers = vi.spyOn(globalThis, 'setTimeout');
    try {
      expect(await readExternalHtmlAsync(html, batchIds)).toEqual(expected);
      expect(timers).not.toHaveBeenCalled();
      const got = await readExternalHtmlAsync(html, batchIds, new AbortController().signal);
      const count = timers.mock.calls.length;
      expect(got).toEqual(expected);
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(32);
    } finally {
      timers.mockRestore();
    }
  });

  it('can cancel partway through a batch of small linked screens', async () => {
    const html = Array.from({ length: 512 }, (_, id) => screen('A', id)).join('');
    const encode = vi.spyOn(insideText, 'bytesFromText');
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 0);
    try {
      await expect(readExternalHtmlAsync(html, batchIds, abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
      expect(encode.mock.calls.length).toBeGreaterThan(0);
      expect(encode.mock.calls.length).toBeLessThan(512);
    } finally {
      clearTimeout(timer);
      encode.mockRestore();
    }
  });

  it('preserves entities, CP437, line ends and DOS EOF at text chunk boundaries', async () => {
    const chunk = 4096;
    const escaped = '&lt;&#199;&#xE9;\n&#10;&amp;';
    for (let split = 0; split <= escaped.length; split++) {
      const prefix = 'A'.repeat(chunk - split);
      const html = screen(prefix + escaped);
      const got = (await readExternalHtmlAsync(html, ['gm-f-0'], new AbortController().signal)).get('gm-f-0')!;
      expect(sameBytes(got, Buffer.concat([Buffer.from(prefix), Buffer.from([60, 128, 130, 13, 10, 13, 10, 38, 26])]))).toBe(true);
    }
    const zeros = '0'.repeat(3 * chunk);
    const cases: [string, Uint8Array][] = [
      [`&#${zeros}199;&#x${zeros}e9;`, Uint8Array.of(128, 130, 26)],
      [`&#${zeros}oops &#x${zeros}`, Buffer.from(`&#${zeros}oops &#x${zeros}\x1a`)],
      ['A'.repeat(chunk - 3) + '&#38;#x26;lt;', Buffer.from('A'.repeat(chunk - 3) + '&#x26;lt;\x1a')],
    ];
    for (const [text, expected] of cases) {
      const html = screen(text);
      expect(sameBytes(readExternalHtml(html, ['gm-f-0']).get('gm-f-0'), expected)).toBe(true);
      expect(sameBytes((await readExternalHtmlAsync(html, ['gm-f-0'], new AbortController().signal)).get('gm-f-0'), expected)).toBe(true);
    }
  });

  for (const id of GAMES) {
    it.skipIf(!have(id))(`${id}: every file comes back from the page byte for byte`, async () => {
      const { files, html } = await exportOne(id, ABOUT);
      const got = await gameFromPageHtml(html);
      expect(got).toBeDefined();
      expect(got!.files.names().sort()).toEqual(files.names().sort());
      for (const n of files.names()) expect(sameBytes(got!.files.get(n), files.get(n)), n).toBe(true);
      // the pictures are on the page once: as <img>, not also in the gzip data
      const game = readSinglePage(html)!;
      const gifs = files.names().filter((n) => n.endsWith('.gif'));
      expect(game.ext!.map(([n]) => n)).toEqual(expect.arrayContaining(gifs));
      expect(game.files.map(([n]) => n).some((n) => n.endsWith('.gif'))).toBe(false);
      expect((await decodeGame(game)).length).toBe(files.names().length);
      // real text, folded, visible credits
      expect(html).toContain('<details>');
      expect(html).toContain('Inside this game');
      expect(html).toContain('<dd>Pat</dd>');
      expect(game.external!.size).toBe(game.ext!.length);
    });
  }

  it.skipIf(!have('goat'))('previews animations and sounds, and keeps the originals', async () => {
    const { html, files } = await exportOne('goat');
    expect(html).toMatch(/<audio controls preload="none" src="data:audio\/wav/);
    expect(html).toMatch(/\(animation preview\)/);
    expect(html).toMatch(/GOAT\.CMF|\.CMF, music/);
    const got = await gameFromPageHtml(html);
    for (const n of files.names().filter((x) => /\.(fli|voc|cmf)$/.test(x))) expect(sameBytes(got!.files.get(n), files.get(n)), n).toBe(true);
  });

  it.skipIf(!have('goat'))('with previews off: no animation or sound previews, everything else stays', async () => {
    const on = await exportOne('goat', ABOUT, true);
    const off = await exportOne('goat', ABOUT, false);
    expect(off.html).not.toMatch(/<audio|animation preview/);
    expect(off.html).toContain('<dd>Pat</dd>');
    expect(off.html).toContain('application/ld+json');
    expect(off.html.length).toBeLessThan(on.html.length);
    const got = await gameFromPageHtml(off.html);
    for (const n of off.files.names()) expect(sameBytes(got!.files.get(n), off.files.get(n)), n).toBe(true);
  });

  it.skipIf(!have('sandcast'))('the JSON-LD is a valid VideoGame', async () => {
    expect.hasAssertions();
    const { html } = await exportOne('sandcast', ABOUT);
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)![1]) as {
      '@context': string;
      '@graph': Record<string, unknown>[];
    };
    expect(ld['@context']).toBe('https://schema.org');
    const game = ld['@graph'][0];
    const str = { type: 'string', minLength: 1 };
    const named = { type: 'object', required: ['@type', 'name'], properties: { '@type': str, name: str } };
    const schema = {
      type: 'object',
      required: ['@type', 'name', 'description', 'author', 'genre', 'screenshot', 'abstract', 'softwareVersion', 'license', 'sameAs', 'contributor'],
      properties: {
        '@type': { const: 'VideoGame' },
        name: str,
        description: str,
        genre: str,
        license: str,
        softwareVersion: { const: '1.2' },
        datePublished: { const: '1994' },
        sameAs: { type: 'string', pattern: '^https?://' },
        abstract: str,
        author: { type: 'array', minItems: 2, items: named },
        contributor: { type: 'array', minItems: 1, items: { ...named, required: ['@type', 'name', 'jobTitle'] } },
        screenshot: {
          type: 'array',
          minItems: 1,
          maxItems: 8,
          items: {
            type: 'object',
            required: ['@type', 'caption', 'width', 'height'],
            properties: { '@type': { const: 'ImageObject' }, width: { type: 'integer' }, height: { type: 'integer' } },
          },
        },
      },
    };
    // ajv's CommonJS default export types as a namespace under this tsconfig
    type AjvLike = { validate: (schema: object, data: unknown) => boolean; errorsText: () => string };
    const Ajv = AjvImport as unknown as new (opts: object) => AjvLike;
    const ajv = new Ajv({ strict: false });
    const ok = ajv.validate(schema, game);
    expect(ajv.errorsText()).toBe('No errors');
    expect(ok).toBe(true);
  });

  it('reports how much the page grows per game', async () => {
    const rows: string[] = [];
    for (const id of GAMES) {
      if (!have(id)) continue;
      const { files, html } = await exportOne(id, ABOUT);
      // the same page without the inside section: every file in the gzip data, as before
      const { encodeGame, fillPage } = await import('../src/export/singlePage');
      const game = await encodeGame({ id: 'x', title: `Game ${id}`, gam: 'x.gam' }, files.entries());
      const old = fillPage(TEMPLATE, game);
      const { html: noPreviews } = await exportOne(id, ABOUT, false);
      rows.push(
        `${id}: ${old.length} -> ${html.length} bytes with previews (${(html.length / old.length).toFixed(2)}x), ${noPreviews.length} without (${(noPreviews.length / old.length).toFixed(2)}x)`,
      );
    }
    console.warn(`Page size growth\n${rows.join('\n')}`);
    expect(rows.length).toBeGreaterThan(0);
  });
});
