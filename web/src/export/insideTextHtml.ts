// Rebuild an exported <pre> in bounded pieces, decoding each entity in the original HTML once.
import { bytesFromText, type TextLayout } from './insideText';

const chunkSize = 4096;

function* textChunks(text: string): Generator<string> {
  for (let i = 0; i < text.length; i += chunkSize) yield text.slice(i, i + chunkSize);
}

const named = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as const;

function characterNumber(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 0x10ffff) throw new Error('The page text contains an invalid character number.');
  return String.fromCodePoint(value);
}

export function unescapeText(text: string): string {
  return text.replace(/&(?:#(\d+)|#[xX]([\da-fA-F]+)|(lt|gt|quot|apos|amp));/g, (_, decimal: string, hex: string, name: keyof typeof named) => {
    if (decimal) return characterNumber(Number(decimal));
    if (hex) return characterNumber(parseInt(hex, 16));
    return named[name];
  });
}

function* decodedChunks(text: string): Generator<string> {
  const tail = /&(?:#(\d+)|#[xX]([\da-fA-F]+)|#[xX]?|[a-z]{0,4})$/;
  let prefix = '';
  let pending: string[] = [];
  let radix = 10;
  let value = 0;
  for (let part of textChunks(text)) {
    // A numeric reference can have any number of leading zeros. Keep its spelling in pieces
    // until a semicolon confirms it, so an unfinished or malformed reference stays literal.
    if (pending.length) {
      const leadingDigits = radix === 10 ? /^\d*/ : /^[\da-f]*/i;
      const digits = leadingDigits.exec(part)![0];
      if (digits) value = (value ? value * radix ** digits.length : 0) + parseInt(digits, radix);
      if (digits.length === part.length) {
        if (digits) pending.push(digits);
        yield '';
        continue;
      }
      if (part[digits.length] === ';') {
        yield characterNumber(value);
        part = part.slice(digits.length + 1);
      } else yield* pending;
      pending = [];
    }
    part = prefix + part;
    const end = tail.exec(part);
    prefix = '';
    if (end) {
      if (end[1] || end[2]) {
        radix = end[1] ? 10 : 16;
        pending.push(end[0]);
        value = parseInt(end[1] || end[2], radix);
      } else prefix = end[0];
      part = part.slice(0, end.index);
    }
    yield unescapeText(part);
  }
  yield* pending;
  if (prefix) yield prefix;
}

/** Each step converts or copies at most a chunk, even when one numeric reference spans many chunks. */
export function* htmlTextBytes(text: string, layout: TextLayout): Generator<void, Uint8Array | undefined> {
  if (text.length <= chunkSize) return bytesFromText(unescapeText(text), layout);
  const chunks: Uint8Array[] = [];
  const body = { ...layout, eof: false };
  let length = 0;
  let encodable = true;
  for (const part of decodedChunks(text)) {
    yield;
    if (encodable && part) {
      const bytes = bytesFromText(part, body);
      if (bytes) {
        chunks.push(bytes);
        length += bytes.length;
      } else encodable = false;
    }
  }
  if (!encodable) return undefined;
  const out = new Uint8Array(length + Number(layout.eof));
  let offset = 0;
  for (const chunk of chunks) {
    yield;
    out.set(chunk, offset);
    offset += chunk.length;
  }
  if (layout.eof) out[length] = 0x1a;
  return out;
}
