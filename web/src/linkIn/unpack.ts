// A game sent by another site, from its files to a game ready to keep: a .zip of the game's
// folder, a game pack (.gmpak, gzipped or not), a page made by "Export as one web page", or
// the game's own files. Every reader is fenced: damaged or hostile data ends in a LinkError
// with a plain message, never a crash, and the limits (protocol.ts) hold after unpacking too.
// DOS programs (.EXE, .COM, .BAT…) are left out; nothing received is ever run.
import { GameFiles, IGNORED_FILE } from '../project/files';
import { isZip, readZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { decodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
import { decodeGame, readSinglePageAsync, type SinglePageGame } from '../export/singlePage';
import { parseGame, gameTitle } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { takeCompanion, type Companion } from '../project/companion';
import { takeFileIdDiz } from '../project/importDiz';
import { LinkError, MAX_FILES, MAX_TOTAL_BYTES, checkLimits, cleanName } from './protocol';

export interface UnpackedGame {
  files: GameFiles;
  gam: string;
  /** The game's title: the sender's name, the exported page's title, or the .gam's own. */
  title: string;
  companion?: Companion;
}

const GZIP = (b: Uint8Array) => b[0] === 0x1f && b[1] === 0x8b;
const PACK = (b: Uint8Array) => b[0] === 0x47 && b[1] === 0x4d && b[2] === 0x50 && b[3] === 0x4b;
const looksHtml = (name: string, b: Uint8Array) =>
  /\.html?$/i.test(name) ||
  /^\s*<(!doctype|html)/i.test(
    String.fromCharCode(...b.subarray(0, 64))
      .replace(/^\uFEFF/, '')
      .replace(/^\xEF\xBB\xBF/, ''),
  );

/** Gunzips at most MAX_TOTAL_BYTES. */
async function gunzip(bytes: Uint8Array, signal?: AbortSignal): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  const canceled = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal?.addEventListener('abort', canceled, { once: true });
  let yielded = 0;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      total += value.length;
      if (total > MAX_TOTAL_BYTES) throw new LinkError('The game unpacks to more than the limit allows.', 'too-big');
      parts.push(value);
      if (signal && total - yielded >= 1024 * 1024) {
        yielded = total;
        await new Promise<void>((done) => setTimeout(done, 0));
      }
    }
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener('abort', canceled);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  signal?.throwIfAborted();
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The game inside a page made by "Export as one web page", unpacked within the limits. */
async function pageGame(bytes: Uint8Array, signal?: AbortSignal): Promise<{ files: [string, Uint8Array][]; title?: string; gam?: string }> {
  signal?.throwIfAborted();
  let game: SinglePageGame | undefined;
  try {
    game = await readSinglePageAsync(new TextDecoder().decode(bytes), signal);
  } catch (e) {
    signal?.throwIfAborted();
    throw new LinkError((e as Error).message || 'The web page’s game is damaged.', 'invalid');
  }
  if (!game) throw new LinkError('That web page holds no game. Only pages made by “Export as one web page” carry one.', 'no-game');
  const list = Array.isArray(game.files) ? game.files : [];
  if (!list.every((f) => Array.isArray(f) && typeof f[0] === 'string' && Number.isInteger(f[1]) && f[1] >= 0) || typeof game.data !== 'string') {
    throw new LinkError('The web page’s game is damaged.', 'invalid');
  }
  const ext = Array.isArray(game.ext) ? game.ext : [];
  if (!ext.every((f) => Array.isArray(f) && typeof f[0] === 'string' && typeof f[1] === 'string' && Number.isInteger(f[2]) && f[2] >= 0))
    throw new LinkError('The web page’s game is damaged.', 'invalid');
  if (list.length + ext.length > MAX_FILES || list.reduce((n, f) => n + f[1], 0) + ext.reduce((n, f) => n + f[2], 0) > MAX_TOTAL_BYTES)
    throw new LinkError('The game is bigger than the limit allows.', 'too-big');
  try {
    return {
      files: await decodeGame(game, game.external, { maxFiles: MAX_FILES, maxBytes: MAX_TOTAL_BYTES, signal }),
      title: typeof game.title === 'string' ? game.title : undefined,
      gam: typeof game.gam === 'string' ? game.gam : undefined,
    };
  } catch (e) {
    signal?.throwIfAborted();
    if (e instanceof LinkError) throw e;
    throw new LinkError('The web page’s game is damaged.', 'invalid');
  }
}

/** One file that holds a whole game (a zip, a pack, an exported page), opened up; undefined when it is just a file. */
async function container(
  name: string,
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<{ files: [string, Uint8Array][]; title?: string; gam?: string } | undefined> {
  if (isZip(bytes)) {
    const entries = await readZip(bytes, { maxEntries: MAX_FILES, maxBytes: MAX_TOTAL_BYTES, signal }).catch((e: Error) => {
      signal?.throwIfAborted();
      throw new LinkError(`The .zip file could not be read (${e.message}).`, /more than/.test(e.message) ? 'too-big' : 'invalid');
    });
    return { files: entries.map((e) => [e.name, e.data]) };
  }
  if (/\.gmpak$/i.test(name) || PACK(bytes) || (GZIP(bytes) && !/\.(gam|gif|fli|cmf|voc)$/i.test(name))) {
    const raw = GZIP(bytes)
      ? await gunzip(bytes, signal).catch((e: unknown) => {
          signal?.throwIfAborted();
          if (e instanceof LinkError) throw e;
          throw new LinkError('The game pack is damaged (it does not unzip).', 'invalid');
        })
      : bytes;
    signal?.throwIfAborted();
    if (!PACK(raw)) return undefined;
    try {
      return { files: decodePack(raw) };
    } catch {
      throw new LinkError('The game pack is damaged or cut short.', 'invalid');
    }
  }
  if (looksHtml(name, bytes)) return pageGame(bytes, signal);
  return undefined;
}

/**
 * The game in these files, checked: a .gam that reads, within the limits, with DOS programs
 * left out. `name` is the sender's name for it, `gam` the .gam it says to play.
 */
export async function unpackGame(input: [string, Uint8Array][], opts: { name?: string; gam?: string; signal?: AbortSignal } = {}): Promise<UnpackedGame> {
  opts.signal?.throwIfAborted();
  checkLimits(input);
  let list = input;
  let title = opts.name;
  let preferred = opts.gam;
  if (input.length === 1) {
    const inner = await container(input[0][0], input[0][1], opts.signal);
    opts.signal?.throwIfAborted();
    if (inner) {
      list = inner.files;
      title ??= cleanName(inner.title);
      preferred ??= inner.gam;
    }
  }
  const files = new GameFiles();
  for (const [n, bytes] of list) if (!n.endsWith('/') && !IGNORED_FILE.test(n)) files.set(n, bytes);
  checkLimits(files.entries());
  let companion: Companion | undefined;
  try {
    companion = takeCompanion(files);
  } catch {
    // a damaged companion (editor-only extras) is left behind; the game itself is fine
    for (const n of files.byExtension('gmx')) files.delete(n);
  }
  companion = takeFileIdDiz(files, companion);
  const gam = files.mainGame(preferred);
  if (!gam)
    throw new LinkError(
      'No game file (.gam) came with the game, so there is nothing to play. Send the whole game folder, a .zip of it, or a one-page export.',
      'no-game',
    );
  let desc: string;
  try {
    const game = parseGame(files.get(gam)!);
    if (!game.scenes.length) throw new Error('no scenes');
    desc = gameTitle(game);
  } catch {
    throw new LinkError(`${gam.toUpperCase()} is damaged or is not a Game-Maker game file.`, 'invalid');
  }
  return { files, gam, title: cleanName(title) ?? cleanName(desc) ?? gam.replace(/\.gam$/i, '').toUpperCase(), companion };
}
