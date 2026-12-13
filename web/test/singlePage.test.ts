// Tests: The one-page game export and importing it back (export/singlePage.ts, project/importPage.ts).
import { describe, expect, it, vi } from 'vitest';
import {
  decodeGame,
  encodeGame,
  fillPage,
  fromBase64,
  GAME_MARK,
  pack,
  readSinglePage,
  readSinglePageAsync,
  scriptJson,
  TITLE_MARK,
  toBase64,
  unpack,
  type SinglePageGame,
} from '../src/export/singlePage';

const files: [string, Uint8Array][] = [
  ['game.gam', new Uint8Array([1, 2, 3])],
  ['empty.snd', new Uint8Array()],
  ['big.pal', Uint8Array.from({ length: 100_000 }, (_, i) => (i * 7) & 255)],
];

// toEqual walks a 100,000-byte array element by element; this compares names and bytes directly.
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && Buffer.compare(a, b) === 0;
const sameFiles = (a: [string, Uint8Array][], b: [string, Uint8Array][]): boolean =>
  a.length === b.length && a.every(([n, d], i) => n === b[i][0] && sameBytes(d, b[i][1]));

describe('one-page export', () => {
  it('packs and unpacks files end to end', () => {
    const { files: index, blob } = pack(files);
    expect(index).toEqual([
      ['game.gam', 3],
      ['empty.snd', 0],
      ['big.pal', 100_000],
    ]);
    expect(sameFiles(unpack(index, blob), files)).toBe(true);
    expect(() => unpack(index, blob.slice(0, 50))).toThrow(/cut short/);
  });

  it('round-trips base64, including large inputs', () => {
    const bytes = files[2][1];
    expect(sameBytes(fromBase64(toBase64(bytes)), bytes)).toBe(true);
    expect(toBase64(new Uint8Array([255, 0, 128]))).toBe('/wCA');
  });

  it('encodes and decodes a game (gzip when available)', async () => {
    const game = await encodeGame({ id: 'test', title: 'Test', gam: 'game.gam' }, files);
    expect(game.enc).toBe(typeof CompressionStream === 'undefined' ? 'raw' : 'gzip');
    expect(sameFiles(await decodeGame(game), files)).toBe(true);
  });

  it('keeps script-breaking text out of the page', () => {
    expect(scriptJson({ a: '</script><!--' })).not.toMatch(/</);
    const game: SinglePageGame = { v: 1, id: 'x', title: 'A & B <$&>', gam: 'g.gam', enc: 'raw', files: [], data: '' };
    const page = fillPage(`<title>${TITLE_MARK}</title><body>${GAME_MARK}<script>run()</script>`, game);
    expect(page).toContain('<title>A &#38; B &#60;$&#38;&#62;</title>');
    expect(page.match(/<\/script>/g)).toHaveLength(2);
    const json = page.match(/id="gm-game">(.*?)<\/script>/)![1];
    expect(JSON.parse(json).title).toBe('A & B <$&>');
    expect(() => fillPage('<html></html>', game)).toThrow(/game slot/);
  });
});

describe('reading a one-page export back', () => {
  it.each([false, true])('ignores a malformed unlisted image (manifest has a listed image: %s)', async (listed) => {
    const game = await encodeGame({ id: 'test', title: 'Test', gam: 'game.gam' }, files.slice(0, 1));
    game.v = 2;
    game.ext = listed ? [['picture.gif', 'gm-f-1', 1]] : [];
    const inside = '<img id="gm-f-stale" src="data:image/gif;base64,?"><img id="gm-f-1" src="data:image/gif;base64,QQ==">';
    const html = fillPage(GAME_MARK, game, { inside });
    const expected = files.slice(0, 1);
    if (listed) expected.push(['picture.gif', Uint8Array.of(65)]);
    for (const read of [readSinglePage(html), await readSinglePageAsync(html), await readSinglePageAsync(html, new AbortController().signal)]) {
      expect(await decodeGame(read!)).toEqual(expected);
    }
  });

  it('honors Cancel during decoding of a picked HTML file', async () => {
    const { gameFromPageFiles } = await import('../src/project/importPage');
    const game = await encodeGame({ id: 'test', title: 'Test', gam: 'game.gam' }, files);
    const file = new File([fillPage(GAME_MARK, game)], 'game.html');
    const abort = new AbortController();
    const decode = globalThis.atob;
    const firstRead = vi.spyOn(globalThis, 'atob').mockImplementationOnce((text) => {
      queueMicrotask(() => abort.abort());
      return decode(text);
    });
    try {
      await expect(gameFromPageFiles([file], abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
      expect(firstRead).toHaveBeenCalledOnce();
    } finally {
      firstRead.mockRestore();
    }
  });

  it('finds the embedded game in a filled page', async () => {
    const game = await encodeGame({ id: 'x', title: 'A </script> title', gam: 'game.gam' }, files);
    const page = fillPage(`<html><head><title>${TITLE_MARK}</title></head><body>${GAME_MARK}<script>var a=1</script></body></html>`, game);
    const back = readSinglePage(page)!;
    expect(back.title).toBe('A </script> title');
    expect(sameFiles(await decodeGame(back), files)).toBe(true);
    expect(readSinglePage('<html><body>nothing</body></html>')).toBeUndefined();
    expect(() => readSinglePage('<script type="application/json" id="gm-game">{oops</script>')).toThrow(/damaged/);
  });
});

describe('importing a one-page export as a project', () => {
  it('turns the page back into game files', async () => {
    const { gameFromPageHtml } = await import('../src/project/importPage');
    const game = await encodeGame({ id: 'x', title: 'My Game', gam: 'GAME.GAM' }, files);
    const got = (await gameFromPageHtml(fillPage(`<title>${TITLE_MARK}</title>${GAME_MARK}`, game)))!;
    expect(got.title).toBe('My Game');
    expect(got.gam).toBe('game.gam');
    expect(got.files.names()).toEqual(['big.pal', 'empty.snd', 'game.gam']);
    expect(await gameFromPageHtml('<p>hi</p>')).toBeUndefined();
  });
});

describe('bounded page decoding', () => {
  it('rejects inflated output beyond its manifest, including trailing raw data', async () => {
    // A two-byte fixture is sufficient; no expanding or memory-exhaustion payload is needed.
    const game = await encodeGame({ id: 'x', title: 'x', gam: 'x.gam' }, [['x.gam', new Uint8Array([1, 2])]]);
    game.files = [['x.gam', 1]];
    await expect(decodeGame(game)).rejects.toThrow(/declared size|trailing/);
    await expect(decodeGame({ ...game, enc: 'raw', data: toBase64(new Uint8Array([1, 2])) })).rejects.toThrow(/trailing/);
    await expect(decodeGame({ ...game, files: [['x.gam', 3]] })).rejects.toThrow(/cut short/);
  });

  it('rejects invalid lengths, counts and totals before decoding data', async () => {
    const game: SinglePageGame = { v: 1, id: 'x', title: 'x', gam: 'x.gam', enc: 'raw', files: [], data: 'not base64' };
    for (const length of [-1, 0.5, Infinity, Number.MAX_SAFE_INTEGER]) {
      await expect(decodeGame({ ...game, files: [['x.gam', length]] })).rejects.toThrow(/length|too large/);
    }
    await expect(decodeGame({ ...game, files: Array.from({ length: 2001 }, () => ['x', 0]) })).rejects.toThrow(/Too many files/);
    await expect(decodeGame({ ...game, ext: [['x', 'id', -1]] })).rejects.toThrow(/length/);
  });
});

it.each([0, 1, 2, 3, 4])('decodes base64 with an active signal and %i bytes, including whitespace and padding', async (length) => {
  const bytes = new Uint8Array(length).fill(255);
  const game: SinglePageGame = {
    v: 1,
    id: 'test',
    title: 'Test',
    gam: 'game.gam',
    enc: 'raw',
    files: [['game.gam', length]],
    data: toBase64(bytes).split('').join(' \n'),
  };
  const decoded = await decodeGame(game, undefined, { maxFiles: 1, maxBytes: 100, signal: new AbortController().signal });
  expect(sameBytes(decoded[0][1], bytes)).toBe(true);
});

it('cancels raw HTML base64 decoding between large slices', async () => {
  const bytes = new Uint8Array(3 * 1024 * 1024);
  const game: SinglePageGame = { v: 1, id: 'test', title: 'Test', gam: 'game.gam', enc: 'raw', files: [['game.gam', bytes.length]], data: toBase64(bytes) };
  const abort = new AbortController();
  vi.useFakeTimers();
  try {
    const pending = decodeGame(game, undefined, { maxFiles: 1, maxBytes: bytes.length, signal: abort.signal });
    const canceled = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    // Decoding has reached its first yield; the rest of the base64 has not been read.
    expect(vi.getTimerCount()).toBe(1);
    abort.abort();
    await vi.runAllTimersAsync();
    await canceled;
  } finally {
    vi.useRealTimers();
  }
});
