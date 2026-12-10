// A budget-limited legacy preview must keep access to music held only in its offline pack.
import { constants, createGzip } from 'node:zlib';
import { encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { afterEach, expect, it, vi } from 'vitest';
import { offlineNames } from '../src/offline/archiveStore';
import { streamHostedGame } from '../src/project/streamGame';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([false, true])('handles delayed music after the preview budget with onLine=%s', async (online) => {
  const gam = serializeGame(newGame('Preview'));
  const first: [string, Uint8Array][] = [
    ['preview.gam', gam],
    ['title.gif', new Uint8Array(200_000)],
  ];
  const members: [string, Uint8Array][] = [...first, ['music.cmf', Uint8Array.of(42)]];
  const raw = encodePack(members);
  const split = encodePack(first).length - 1; // before the music member, without the end marker
  const gzip = createGzip();
  const chunks: Buffer[] = [];
  gzip.on('data', (chunk: Buffer) => chunks.push(chunk));
  gzip.write(raw.subarray(0, split));
  await new Promise<void>((resolve, reject) => {
    gzip.once('error', reject);
    gzip.flush(constants.Z_SYNC_FLUSH, resolve);
  });
  const prefix = Buffer.concat(chunks);
  chunks.length = 0;
  gzip.end(raw.subarray(split));
  await new Promise<void>((resolve, reject) => {
    gzip.on('end', resolve);
    gzip.on('error', reject);
  });
  const tail = Buffer.concat(chunks);

  const path = `games/preview-budget-${online}/`;
  const url = `./${path}budget.gmpak`;
  const base = 'https://example.test/';
  vi.stubGlobal('navigator', { onLine: online });
  vi.stubGlobal('location', { href: base });
  // A fresh session: only the archive is stored, with no loose-file fallback copy.
  vi.stubGlobal('caches', {
    has: async (name: string) => name === offlineNames(base).browsing,
    open: async () => ({ match: async (request: string) => (request === new URL(url, base).href ? new Response('stored') : undefined) }),
  });
  let signal: AbortSignal | undefined;
  let release!: () => void;
  const fetch = vi.fn(async (request: string, init?: RequestInit) => {
    if (request !== url) return new Response(null, { status: 404 });
    signal = init?.signal ?? undefined;
    return new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(prefix);
          release = () => {
            controller.enqueue(tail);
            controller.close();
          };
          signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')), { once: true });
        },
      }),
    );
  });
  vi.stubGlobal('fetch', fetch);
  vi.useFakeTimers();
  const entry = { id: path, title: 'Preview', kind: 'gameware' as const, path, pack: 'budget.gmpak', gam: 'preview.gam', files: members.map(([name]) => name) };
  const game = streamHostedGame(entry, './', 4, 192 * 1024);
  await game.started;
  await vi.waitFor(() => expect(game.files.has('title.gif')).toBe(true), { interval: 1 });
  // Run the budget check while the chunk containing music is still withheld.
  await vi.runOnlyPendingTimersAsync();
  expect(game.files.has('music.cmf')).toBe(false);
  const wait = game.files.stream!.need(['music.cmf']);
  expect(wait).toBeInstanceOf(Promise);
  if (!signal?.aborted) release();
  await wait;
  await game.done;

  if (online) {
    expect(signal?.aborted).toBe(true);
    expect(fetch.mock.calls.map(([request]) => request)).toEqual([url, `./${path}music.cmf`]);
  } else {
    expect(game.files.get('music.cmf')).toEqual(Uint8Array.of(42));
    expect(signal?.aborted).toBe(false);
    expect(game.files.names()).toEqual(members.map(([name]) => name).sort());
    expect(fetch.mock.calls.map(([request]) => request)).toEqual([url]);
  }
});
