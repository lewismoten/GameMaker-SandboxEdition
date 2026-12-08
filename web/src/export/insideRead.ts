// Reads back the files an exported page keeps as page content (insideGame.ts): a GIF's bytes from its
// <img> data: URL, a text screen from its <pre>. `readExternalHtml` works on the page's text (an
// importer, a test, no DOM); its async variant lets linked imports cancel. `readExternalDom`
// works on the live page, for the player.
import { bytesFromText, type TextLayout } from './insideText';
import { htmlTextBytes, unescapeText } from './insideTextHtml';

export function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Decode large linked pages in slices so a Cancel click can interrupt base64 work too. */
export async function decodeBase64(text: string, signal?: AbortSignal): Promise<Uint8Array> {
  signal?.throwIfAborted();
  if (!signal) return fromBase64(text);
  // atob accepts ASCII whitespace; remove it before choosing quartet boundaries.
  const clean = text.replace(/[\t\n\f\r ]/g, '');
  const slice = 1024 * 1024; // a multiple of four base64 characters
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let at = 0;
  for (let i = 0; i < clean.length; i += slice) {
    signal.throwIfAborted();
    const part = clean.slice(i, i + slice);
    if (i + slice < clean.length && part.includes('=')) throw new Error('Invalid base64 padding');
    const bytes = fromBase64(part);
    out.set(bytes, at);
    at += bytes.length;
    if (i + slice < clean.length) await new Promise<void>((done) => setTimeout(done, 0));
  }
  signal.throwIfAborted();
  return out.subarray(0, at);
}

const dataUrlBase64 = (url: string | null | undefined): string | undefined => /^data:[^,;]*;base64,(.*)$/s.exec(url ?? '')?.[1];

/** The bytes of a `data:...;base64,...` URL. */
function dataUrlBytes(url: string | null | undefined): Uint8Array | undefined {
  const text = dataUrlBase64(url);
  return text === undefined ? undefined : fromBase64(text);
}

function layoutOf(code: string | null | undefined, eol: string | null | undefined, eof: boolean): TextLayout | undefined {
  return code === 'cp437' && (eol === 'crlf' || eol === 'lf') ? { code, eol, eof } : undefined;
}

const attr = (tag: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** Locate file elements without decoding them until the reader is ready. */
function* externalElements(html: string, ids: string[]): Generator<{ id: string; base64: string } | { id: string; text: string; layout: TextLayout }> {
  const requested = new Set(ids);
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const id = attr(m[0], 'id');
    if (id === undefined || !requested.has(id)) continue;
    const base64 = dataUrlBase64(attr(m[0], 'src'));
    if (base64 !== undefined) yield { id, base64 };
  }
  for (const m of html.matchAll(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/g)) {
    const id = attr(m[1], 'id');
    if (id === undefined || !requested.has(id)) continue;
    const layout = layoutOf(attr(m[1], 'data-gm-code'), attr(m[1], 'data-gm-eol'), attr(m[1], 'data-gm-eof') === '1');
    // the browser drops one newline right after <pre>
    if (layout) yield { id, text: m[2].replace(/^\n/, ''), layout };
  }
}

/** Element id -> file bytes, for the elements requested by the manifest. */
export function readExternalHtml(html: string, ids: string[]): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const el of externalElements(html, ids)) {
    const bytes = 'base64' in el ? fromBase64(el.base64) : bytesFromText(unescapeText(el.text), el.layout);
    if (bytes) out.set(el.id, bytes);
  }
  return out;
}

/** Linked imports give Cancel a turn within large files and across batches of small screens. */
export async function readExternalHtmlAsync(html: string, ids: string[], signal?: AbortSignal): Promise<Map<string, Uint8Array>> {
  if (!signal) return readExternalHtml(html, ids);
  signal.throwIfAborted();
  const out = new Map<string, Uint8Array>();
  const sliceBudget = 32;
  let remaining = sliceBudget;
  const pause = async () => {
    await new Promise<void>((done) => setTimeout(done, 0));
    signal.throwIfAborted();
    remaining = sliceBudget;
  };
  for (const el of externalElements(html, ids)) {
    if (remaining <= 0) await pause();
    let bytes: Uint8Array | undefined;
    if ('base64' in el) {
      bytes = await decodeBase64(el.base64, signal);
      remaining = 0; // Give Cancel a turn before another element or the final result.
    } else {
      remaining--;
      const chunks = htmlTextBytes(el.text, el.layout);
      let step = chunks.next();
      while (!step.done) {
        if (remaining <= 0) await pause();
        remaining--;
        step = chunks.next();
      }
      bytes = step.value;
    }
    if (bytes) out.set(el.id, bytes);
  }
  if (remaining < sliceBudget) {
    // Let pending UI microtasks queue Cancel before scheduling the final task boundary.
    await Promise.resolve();
    await pause();
  }
  signal.throwIfAborted();
  return out;
}

/** The same from the live page. */
export function readExternalDom(doc: Document, ids: string[]): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const id of ids) {
    const el = doc.getElementById(id);
    if (!el) continue;
    let bytes: Uint8Array | undefined;
    if (el instanceof HTMLImageElement) bytes = dataUrlBytes(el.getAttribute('src'));
    else {
      const layout = layoutOf(el.dataset.gmCode, el.dataset.gmEol, el.dataset.gmEof === '1');
      bytes = layout && bytesFromText(el.textContent ?? '', layout);
    }
    if (bytes) out.set(id, bytes);
  }
  return out;
}
