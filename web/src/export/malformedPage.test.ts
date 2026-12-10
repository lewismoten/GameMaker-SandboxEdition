// Damaged exported pages must give readable errors through both page readers and the importer.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { gameFromPageFiles, gameFromPageHtml } from '../project/importPage';
import { decodeGame, fillPage, GAME_MARK, readSinglePage, readSinglePageAsync, toBase64, type SinglePageGame } from './singlePage';

const fixture = (name: string) => readFileSync(new URL(`./test-fixtures/malformed/${name}`, import.meta.url));
const gzipMessage = 'The page game data is damaged or cut short.';
const entityMessage = 'The page text contains an invalid character number.';
const source = new Uint8Array(readFileSync(new URL('../../../cd/gameware/donut/donut.gam', import.meta.url)));
const pageGame = (bytes: Uint8Array): SinglePageGame => ({
  v: 1,
  id: 'test',
  title: 'Test',
  gam: 'donut.gam',
  enc: 'gzip',
  files: [['donut.gam', source.length]],
  data: toBase64(bytes),
});

describe('malformed page data', () => {
  it.each(['decoder', 'HTML importer', 'file importer'])('reports a truncated gzip trailer through the %s', async (route) => {
    // gzip of cd/gameware/donut/donut.gam with its final byte removed.
    const game = pageGame(fixture('truncated-game.gz'));
    const html = fillPage(GAME_MARK, game);
    const read =
      route === 'decoder' ? decodeGame(game) : route === 'HTML importer' ? gameFromPageHtml(html) : gameFromPageFiles([new File([html], 'game.html')]);
    await expect(read).rejects.toMatchObject({ name: 'Error', message: gzipMessage, cause: expect.any(Error) });
  });

  it('keeps valid data, size errors and cancellation distinct from damaged gzip', async () => {
    const game = pageGame(gzipSync(source));
    const decoded = await decodeGame(game);
    expect(Buffer.compare(decoded[0][1], source)).toBe(0);
    await expect(decodeGame({ ...game, files: [['donut.gam', source.length - 1]] })).rejects.toThrow('expands beyond its declared size');
    await expect(decodeGame({ ...game, files: [['donut.gam', source.length + 1]] })).rejects.toThrow('cut short (at donut.gam)');
    const abort = new AbortController();
    abort.abort();
    await expect(decodeGame(game, undefined, { maxFiles: 1, maxBytes: source.length, signal: abort.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reports invalid character numbers through synchronous page import', async () => {
    const html = fixture('invalid-text-entity.html').toString();
    expect(() => readSinglePage(html)).toThrow(new Error(entityMessage));
    await expect(gameFromPageHtml(html)).rejects.toMatchObject({ name: 'Error', message: entityMessage });
  });

  it.each([
    ['decimal', '1114112'],
    ['hexadecimal', 'x110000'],
    ['overflow', '9'.repeat(400)],
  ])('rejects an invalid %s entity across a text chunk boundary', async (_label, number) => {
    const html = fixture('invalid-text-entity.html')
      .toString()
      .replace('&#1114112;', 'A'.repeat(4093) + `&#${number};`);
    vi.useFakeTimers();
    try {
      const pending = readSinglePageAsync(html, new AbortController().signal);
      await Promise.all([expect(pending).rejects.toMatchObject({ name: 'Error', message: entityMessage }), vi.runAllTimersAsync()]);
    } finally {
      vi.useRealTimers();
    }
  });
});
