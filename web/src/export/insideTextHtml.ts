// Rebuild an exported <pre> in bounded pieces. Each entity pass sees the output of the preceding
// pass, just as in the string reader's decimal, hexadecimal, then named replacements.
import { bytesFromText, type TextLayout } from './insideText';

const chunkSize = 4096;

function* textChunks(text: string): Generator<string> {
  for (let i = 0; i < text.length; i += chunkSize) yield text.slice(i, i + chunkSize);
}

function replaceNumbers(text: string, radix: 10 | 16): string {
  const pattern = radix === 10 ? /&#(\d+);/g : /&#x([\da-f]+);/gi;
  return text.replace(pattern, (_, digits: string) => String.fromCodePoint(parseInt(digits, radix)));
}

function* numericEntities(input: Iterable<string>, radix: 10 | 16): Generator<string> {
  const tail = radix === 10 ? /(?:&#(\d+)|&#?)$/ : /(?:&#x([\da-f]+)|&#x?|&)$/i;
  const leadingDigits = radix === 10 ? /^\d*/ : /^[\da-f]*/i;
  let prefix = '';
  let pending: string[] = [];
  let value = 0;
  for (let part of input) {
    // A numeric reference can have any number of leading zeros. Keep its spelling in pieces
    // until a semicolon confirms it, so an unfinished or malformed reference stays literal.
    if (pending.length) {
      const digits = leadingDigits.exec(part)![0];
      if (digits) value = (value ? value * radix ** digits.length : 0) + parseInt(digits, radix);
      if (digits.length === part.length) {
        if (digits) pending.push(digits);
        yield '';
        continue;
      }
      if (part[digits.length] === ';') {
        yield String.fromCodePoint(value);
        part = part.slice(digits.length + 1);
      } else yield* pending;
      pending = [];
    }
    part = prefix + part;
    const end = tail.exec(part);
    prefix = '';
    if (end) {
      if (end[1]) {
        pending.push(end[0]);
        value = parseInt(end[1], radix);
      } else prefix = end[0];
      part = part.slice(0, end.index);
    }
    yield replaceNumbers(part, radix);
  }
  yield* pending;
  if (prefix) yield prefix;
}

const named = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as const;

const replaceNames = (text: string) => text.replace(/&(lt|gt|quot|apos|amp);/g, (_, name: keyof typeof named) => named[name]);

export const unescapeText = (text: string): string => replaceNames(replaceNumbers(replaceNumbers(text, 10), 16));

function* namedEntities(input: Iterable<string>): Generator<string> {
  let prefix = '';
  for (const part of input) {
    const text = prefix + part;
    prefix = /&[a-z]{0,4}$/.exec(text)?.[0] ?? '';
    yield replaceNames(text.slice(0, text.length - prefix.length));
  }
  if (prefix) yield prefix;
}

/** Each step converts or copies at most a chunk, even when one numeric reference spans many chunks. */
export function* htmlTextBytes(text: string, layout: TextLayout): Generator<void, Uint8Array | undefined> {
  if (text.length <= chunkSize) return bytesFromText(unescapeText(text), layout);
  const decoded = namedEntities(numericEntities(numericEntities(textChunks(text), 10), 16));
  const chunks: Uint8Array[] = [];
  const body = { ...layout, eof: false };
  let length = 0;
  let encodable = true;
  for (const part of decoded) {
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
