// Explicit legacy file demands can outwait a pack without canceling other archive readers.
import { gzipSync } from 'node:zlib';
import { encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
import { afterEach, expect, it, vi } from 'vitest';
import { fetchSiteFile, openPack } from '../src/project/hostedFiles';
import { streamHostedGame } from '../src/project/streamGame';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const archive = gzipSync(
  encodePack([
    ['one.gif', Uint8Array.of(42)],
    ['two.gif', Uint8Array.of(9)],
  ]),
);

it.each(['fetch', '202 build'] as const)('bounds an explicit demand behind a pending %s and preserves shared readers', async (mode) => {
  vi.useFakeTimers();
  const entry = {
    id: mode,
    title: 'Pending',
    kind: 'gameware' as const,
    path: `games/pending-${mode}/`,
    pack: 'game.gmpak',
    gam: null,
    files: ['one.gif', 'two.gif'],
  };
  let built = false;
  let release: ((response: Response) => void) | undefined;
  let signal: AbortSignal | null | undefined;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.endsWith('.gmpak')) return new Response(Uint8Array.of(7));
    signal = init?.signal;
    if (built) return new Response(archive);
    if (mode === '202 build') return new Response(null, { status: 202 });
    return new Promise<Response>((resolve) => (release = resolve));
  });
  vi.stubGlobal('fetch', fetch);
  const shared = openPack(entry)!;
  const game = streamHostedGame({ ...entry, files: ['one.gif'] });
  const need = game.files.stream!.need(['ONE.GIF'])!;
  let ready = false;
  void need.then(() => (ready = true));
  try {
    await vi.advanceTimersByTimeAsync(20_000);
    const repeated = game.files.stream!.need(['one.gif']);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(ready).toBe(false);
    expect(fetch.mock.calls.every(([url]) => url.endsWith('.gmpak'))).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(ready).toBe(true);
    await repeated;
    await game.done;
    expect(game.files.get('one.gif')).toEqual(Uint8Array.of(7));
    expect(game.files.has('two.gif')).toBe(false);
    expect(fetch.mock.calls.filter(([url]) => !url.endsWith('.gmpak')).map(([url]) => url)).toEqual([`./${entry.path}one.gif`]);
    expect(signal?.aborted).toBe(false);
  } finally {
    built = true;
    release?.(new Response(archive));
    await vi.advanceTimersByTimeAsync(30_000);
    await shared.done;
    shared.stop();
    await game.done;
  }
  expect(shared.files.get('one.gif')).toEqual(Uint8Array.of(42));
  expect(shared.files.get('two.gif')).toEqual(Uint8Array.of(9));
  expect(game.files.get('one.gif')).toEqual(Uint8Array.of(7));
  expect(game.files.has('two.gif')).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

it.each([200, 404])('accepts the pack after a loose fallback returns %s or is still in flight', async (status) => {
  vi.useFakeTimers();
  let releasePack!: (response: Response) => void;
  let releaseLoose: ((response: Response) => void) | undefined;
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('.gmpak')) return new Promise<Response>((resolve) => (releasePack = resolve));
    if (status === 404) return new Response(null, { status });
    return new Promise<Response>((resolve) => (releaseLoose = resolve));
  });
  vi.stubGlobal('fetch', fetch);
  const entry = {
    id: `race-${status}`,
    title: 'Race',
    kind: 'gameware' as const,
    path: `games/pack-race-${status}/`,
    pack: 'game.gmpak',
    gam: null,
    files: ['one.gif', 'two.gif'],
  };
  const game = streamHostedGame(entry);
  const need = game.files.stream!.need(['one.gif'])!;
  let ready = false;
  void need.then(() => (ready = true));
  await vi.advanceTimersByTimeAsync(30_000);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`./${entry.path}game.gmpak`, `./${entry.path}one.gif`]);
  expect(ready).toBe(false);
  releasePack(new Response(archive));
  await need;
  await game.done;
  expect(game.files.get('one.gif')).toEqual(Uint8Array.of(42));
  expect(game.files.get('two.gif')).toEqual(Uint8Array.of(9));
  releaseLoose?.(new Response(Uint8Array.of(7)));
  await vi.advanceTimersByTimeAsync(0);
  expect(game.files.get('one.gif')).toEqual(Uint8Array.of(42));
  expect(vi.getTimerCount()).toBe(0);
});

it.each(['pending', 'complete', 'failed'] as const)('frees all four losing fallback slots while the pack is %s', async (state) => {
  vi.useFakeTimers();
  const firstFour = ['a.gif', 'b.gif', 'c.gif', 'd.gif'];
  const entry = {
    id: `slots-${state}`,
    title: 'Slots',
    kind: 'gameware' as const,
    path: `games/pack-slots-${state}/`,
    pack: 'game.gmpak',
    gam: null,
    files: [...firstFour, 'e.gif'],
  };
  let body!: ReadableStreamDefaultController<Uint8Array>;
  const releases: ((response: Response) => void)[] = [];
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('.gmpak')) return new Response(new ReadableStream<Uint8Array>({ start: (controller) => (body = controller) }));
    if (url.endsWith('e.gif')) return new Response(Uint8Array.of(7));
    return new Promise<Response>((resolve) => releases.push(resolve));
  });
  vi.stubGlobal('fetch', fetch);
  const sharedPack = openPack(entry)!;
  const game = streamHostedGame(entry); // default concurrency: four
  const need = game.files.stream!.need(firstFour)!;
  let fifthReady = false;
  try {
    await vi.advanceTimersByTimeAsync(30_000);
    expect(releases).toHaveLength(4);
    const sharedLoose = fetchSiteFile(`./${entry.path}a.gif`);
    expect(fetch).toHaveBeenCalledTimes(5);
    body.enqueue(gzipSync(encodePack(firstFour.map((name) => [name, Uint8Array.of(42)]))));
    await need;
    expect(game.files.names()).toEqual(firstFour);
    if (state === 'complete') body.close();
    if (state === 'failed') body.error(new Error('Pack interrupted after four files'));
    if (state !== 'pending') expect(await sharedPack.done).toBe(state === 'complete');
    const fifth = game.files.stream!.need(['e.gif'])!;
    void fifth.then(() => (fifthReady = true));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fifthReady).toBe(true);
    expect(game.files.get('e.gif')).toEqual(Uint8Array.of(7));
    await game.done;
    // A separate consumer still owns the loose request; its eventual result must survive.
    for (const release of releases) release(new Response(Uint8Array.of(9)));
    expect(await sharedLoose).toEqual(Uint8Array.of(9));
    await vi.advanceTimersByTimeAsync(0);
    for (const name of firstFour) expect(game.files.get(name)).toEqual(Uint8Array.of(42));
  } finally {
    if (state === 'pending') body.close();
    for (const release of releases) release(new Response(Uint8Array.of(9)));
    await vi.advanceTimersByTimeAsync(0);
    await sharedPack.done;
    sharedPack.stop();
    await game.done;
  }
  expect(vi.getTimerCount()).toBe(0);
});

it('does not release slots twice when losing loose requests settle during later downloads', async () => {
  vi.useFakeTimers();
  const firstFour = ['a.gif', 'b.gif', 'c.gif', 'd.gif'];
  const later = ['e.gif', 'f.gif', 'g.gif', 'h.gif', 'i.gif'];
  const entry = {
    id: 'late-loose-slots',
    title: 'Late loose slots',
    kind: 'gameware' as const,
    path: 'games/late-loose-slots/',
    pack: 'game.gmpak',
    gam: null,
    files: [...firstFour, ...later],
  };
  let body!: ReadableStreamDefaultController<Uint8Array>;
  const releases = new Map<string, (response: Response) => void>();
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('.gmpak')) return new Response(new ReadableStream<Uint8Array>({ start: (controller) => (body = controller) }));
    return new Promise<Response>((resolve) => releases.set(url, resolve));
  });
  vi.stubGlobal('fetch', fetch);
  const sharedPack = openPack(entry)!;
  const game = streamHostedGame(entry);
  const need = game.files.stream!.need(firstFour)!;
  const release = (name: string) => releases.get(`./${entry.path}${name}`)?.(new Response(Uint8Array.of(7)));
  try {
    await vi.advanceTimersByTimeAsync(30_000);
    expect(releases.size).toBe(4);
    const laterNeed = game.files.stream!.need(later)!;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(releases.size).toBe(4); // later fallbacks are queued behind the occupied slots
    body.enqueue(gzipSync(encodePack(firstFour.map((name) => [name, Uint8Array.of(42)]))));
    await need;
    await vi.advanceTimersByTimeAsync(0);
    expect([...releases.keys()]).toEqual([...firstFour, ...later.slice(0, 4)].map((name) => `./${entry.path}${name}`));
    firstFour.forEach(release);
    await vi.advanceTimersByTimeAsync(0);
    expect(releases.size).toBe(8); // the four newer downloads still own all four slots
    for (const name of firstFour) expect(game.files.get(name)).toEqual(Uint8Array.of(42));
    release(later[0]);
    await vi.advanceTimersByTimeAsync(0);
    expect(releases.has(`./${entry.path}i.gif`)).toBe(true);
    later.forEach(release);
    await laterNeed;
  } finally {
    body.close();
    await sharedPack.done;
    sharedPack.stop();
    for (const name of entry.files) {
      release(name);
      await vi.advanceTimersByTimeAsync(0);
    }
    await game.done;
  }
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps a healthy 202 build on its normal retry path and cancels the loose-file deadline', async () => {
  vi.useFakeTimers();
  let attempts = 0;
  const fetch = vi.fn(async () => (++attempts <= 3 ? new Response(null, { status: 202 }) : new Response(archive)));
  vi.stubGlobal('fetch', fetch);
  const entry = {
    id: 'healthy',
    title: 'Healthy',
    kind: 'gameware' as const,
    path: 'games/healthy-build/',
    pack: 'game.gmpak',
    gam: 'one.gif',
    files: ['one.gif', 'two.gif'],
  };
  const game = streamHostedGame(entry);
  const need = game.files.stream!.need(['two.gif']);
  await vi.advanceTimersByTimeAsync(13_999);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(game.files.names()).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  await need;
  await game.started;
  await game.done;
  expect(game.files.get('one.gif')).toEqual(Uint8Array.of(42));
  expect(game.files.get('two.gif')).toEqual(Uint8Array.of(9));
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(fetch).toHaveBeenCalledTimes(4);
});
