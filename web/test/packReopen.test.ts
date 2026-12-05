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

it('hydrates a lean legacy home preview before opening its warm pack', async () => {
  const { newGame, serializeGame } = await import('@lewismoten/gamemaker-sandbox-engine/formats/game');
  vi.stubGlobal('IntersectionObserver', class {});
  const { catalogGame } = await import('../src/editor/shell/homeGames');
  const gam = serializeGame(newGame('Preview'));
  const members: [string, Uint8Array][] = [
    ['preview.gam', gam],
    ['empty.txt', new Uint8Array()],
  ];
  const entry = { id: 'lean-preview', title: 'Preview', kind: 'gameware' as const, path: 'games/lean-preview/', pack: 'game.gmpak', gam: 'preview.gam' };
  const fetch = vi.fn(async (url: string) => {
    if (url === './games/catalog-files.json')
      return Response.json({ [entry.id]: { files: members.map(([name]) => name), sizes: members.map(([, b]) => b.length) } });
    if (url.endsWith('.gmpak')) return new Response(new Uint8Array(gzipSync(encodePack(members))));
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetch);
  const warm = streamHostedGame({ ...entry, files: members.map(([name]) => name) });
  await warm.done;
  fetch.mockClear();
  const files = await catalogGame(entry, 'gameware').previewFiles!();
  expect(files.get('preview.gam')).toEqual(gam);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['./games/catalog-files.json']);
});

it.each(['open', 'warm'] as const)('evicts old zero-byte packs loaded by %s while retaining recent packs and active readers', async (mode) => {
  const { openPack, warmPack } = await import('../src/project/hostedFiles');
  const archive = new Uint8Array(gzipSync(encodePack([['empty.txt', new Uint8Array()]])));
  const fetch = vi.fn(async () => new Response(archive));
  vi.stubGlobal('fetch', fetch);
  const entry = (id: number) => ({ path: `games/empty-cache-${mode}-${id}/`, pack: 'game.gmpak' });
  const active = openPack(entry(-1))!;
  await active.done;
  for (let id = 0; id < 129; id++) {
    if (mode === 'warm') warmPack(entry(id));
    const pack = openPack(entry(id))!;
    expect(await pack.done).toBe(true);
    pack.stop();
  }
  fetch.mockClear();
  for (const id of [-1, 128]) {
    const pack = openPack(entry(id))!;
    expect(await pack.done).toBe(true);
    expect(pack.files.get('empty.txt')).toEqual(new Uint8Array());
    pack.stop();
  }
  expect(fetch).not.toHaveBeenCalled();
  const evicted = openPack(entry(0))!;
  expect(await evicted.done).toBe(true);
  evicted.stop();
  active.stop();
  expect(fetch).toHaveBeenCalledOnce();
});

it('evicts an oversized decoded pack after its active readers release it', async () => {
  const { openPack } = await import('../src/project/hostedFiles');
  const archive = new Uint8Array(gzipSync(encodePack([['large.bin', new Uint8Array(25 << 20)]])));
  const fetch = vi.fn(async () => new Response(archive));
  vi.stubGlobal('fetch', fetch);
  const entry = { path: 'games/large-cache/', pack: 'game.gmpak' };
  const first = openPack(entry)!;
  expect(await first.done).toBe(true);
  expect(first.files.get('large.bin')?.length).toBe(25 << 20);
  const shared = openPack(entry)!;
  expect(await shared.done).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
  first.stop();
  shared.stop();
  const reopened = openPack(entry)!;
  expect(await reopened.done).toBe(true);
  reopened.stop();
  expect(fetch).toHaveBeenCalledTimes(2);
});
