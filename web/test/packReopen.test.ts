// A cached slide list can name pictures before the pack has replayed their entries.
import { gzipSync } from 'node:zlib';
import { encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
import { createZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { afterEach, expect, it, vi } from 'vitest';
import { OfflineMissingError } from '../src/offline/availability';
import { streamHostedGame } from '../src/project/streamGame';

afterEach(() => vi.unstubAllGlobals());

/** A browser with no saved offline copy or browsing cache entries. */
function browserWithoutStoredFiles(onLine: boolean) {
  const navigator = { onLine };
  vi.stubGlobal('navigator', navigator);
  vi.stubGlobal('location', { href: 'https://example.test/' });
  vi.stubGlobal('caches', {
    has: async () => false,
    open: async () => ({ match: async () => undefined }),
  });
  return navigator;
}

it('reopens a completed ZIP offline from session memory without a saved copy', async () => {
  const navigator = browserWithoutStoredFiles(true);
  const archive = await createZip([{ name: 'music.cmf', data: Uint8Array.of(42) }]);
  const fetch = vi.fn(async () => {
    if (!navigator.onLine) throw new TypeError('Offline');
    return new Response(new Uint8Array(archive));
  });
  vi.stubGlobal('fetch', fetch);
  const entry = { id: 'warm-zip', title: 'Warm ZIP', kind: 'gameware' as const, path: 'games/warm-zip/', pack: 'game.zip', gam: null, files: ['music.cmf'] };
  const first = streamHostedGame(entry);
  await first.done;
  expect(first.files.get('music.cmf')).toEqual(Uint8Array.of(42));
  expect(fetch).toHaveBeenCalledOnce();

  navigator.onLine = false;
  fetch.mockClear();
  const reopened = streamHostedGame(entry);
  await reopened.started;
  await reopened.done;
  expect(reopened.files.get('music.cmf')).toEqual(Uint8Array.of(42));
  expect(fetch).not.toHaveBeenCalled();
});

it('rejects a ZIP offline when neither session memory nor persistent storage has it', async () => {
  browserWithoutStoredFiles(false);
  const fetch = vi.fn(async () => {
    throw new TypeError('Offline');
  });
  vi.stubGlobal('fetch', fetch);
  const entry = { id: 'cold-zip', title: 'Cold ZIP', kind: 'gameware' as const, path: 'games/cold-zip/', pack: 'game.zip', gam: null, files: ['music.cmf'] };
  const game = streamHostedGame(entry);
  await expect(game.done).rejects.toBeInstanceOf(OfflineMissingError);
  expect(game.files.names()).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

it.each(['gmpak', 'zip'])('reopens a cached .%s slide list with all its files and no further requests', async (extension) => {
  const members: [string, Uint8Array][] = [
    ['title.lst', new TextEncoder().encode('TITLE.GIF 5\r\n')],
    ['title.gif', Uint8Array.of(1)],
  ];
  const archive = extension === 'zip' ? await createZip(members.map(([name, data]) => ({ name, data }))) : gzipSync(encodePack(members));
  const path = 'games/slides/';
  const pack = `slides.${extension}`;
  const url = `./${path}${pack}`;
  const fetch = vi.fn(async (request: string) => (request === url ? new Response(new Uint8Array(archive)) : new Response(null, { status: 404 })));
  vi.stubGlobal('fetch', fetch);
  const names = members.map(([name]) => name).sort();
  const entry = { id: 'slides', title: 'Slides', kind: 'gameware' as const, path, pack, files: names, gam: null };

  const first = streamHostedGame(entry);
  await first.done;
  expect(first.files.names()).toEqual(names);
  expect(fetch.mock.calls.map(([request]) => request)).toEqual([url]);

  fetch.mockClear();
  const second = streamHostedGame(entry);
  await second.done;
  expect(second.files.names()).toEqual(names);
  expect(fetch).not.toHaveBeenCalled();
});
