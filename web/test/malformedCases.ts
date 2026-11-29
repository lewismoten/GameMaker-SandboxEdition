// Malformed-file cases for the vitest matrix (malformedReaders.test.ts): real original files from cd/gameware, cut,
// bit-flipped, padded, given huge header values or replaced by odd bytes, then a verdict on how a reader took each.
// Deterministic and small, so it runs with the fast tests; `npm run fuzz:files` is the seeded, isolated, slower search.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const GAMEWARE = fileURLToPath(new URL('../../cd/gameware/', import.meta.url));

/** The bytes of one original CD file, e.g. `real('donut/donut.gam')`. */
export function real(path: string): Uint8Array {
  return new Uint8Array(readFileSync(GAMEWARE + path));
}

/** A named mutation of a source file. */
export interface Mutant {
  kind: string;
  bytes: Uint8Array;
}

const put = (src: Uint8Array, at: number, value: number, width: number) => {
  const c = Uint8Array.from(src);
  for (let i = 0; i < width && at + i < c.length; i++) c[at + i] = (value >>> (8 * i)) & 255;
  return c;
};
const flip = (src: Uint8Array, at: number, mask: number) => {
  const c = Uint8Array.from(src);
  if (c.length) c[Math.min(at, c.length - 1)] ^= mask;
  return c;
};

const grow = (src: Uint8Array, size: number, repeat: boolean) => {
  const c = new Uint8Array(size);
  c.set(src);
  if (repeat) c.set(src, src.length);
  return c;
};

/** Every mutation of `src`; `other` is a different format's file (the wrong-type case). */
export function mutants(src: Uint8Array, other: Uint8Array): Mutant[] {
  const n = src.length;
  const out: Mutant[] = [
    { kind: 'empty', bytes: src.slice(0, 0) },
    { kind: 'one byte', bytes: src.slice(0, 1) },
    ...[8, 16, 24, 64].map((at) => ({ kind: `cut at ${at}`, bytes: src.slice(0, at) })),
    { kind: 'cut at a quarter', bytes: src.slice(0, n >> 2) },
    { kind: 'cut in half', bytes: src.slice(0, n >> 1) },
    { kind: 'last byte missing', bytes: src.slice(0, Math.max(0, n - 1)) },
    { kind: 'first bit flipped', bytes: flip(src, 0, 1) },
    { kind: 'high bit flipped at 5', bytes: flip(src, 5, 0x80) },
    { kind: 'middle byte inverted', bytes: flip(src, n >> 1, 0xff) },
    { kind: 'last byte inverted', bytes: flip(src, n - 1, 0xff) },
    { kind: 'wrong magic', bytes: put(src, 0, ~(src[0] | (src[1] << 8) | (src[2] << 16) | (src[3] << 24)), 4) },
    { kind: 'doubled', bytes: grow(src, 2 * n, true) },
    { kind: 'padded 64 KiB', bytes: grow(src, n + 65536, false) },
    { kind: 'all zero', bytes: new Uint8Array(n) },
    { kind: 'all 0xff', bytes: new Uint8Array(n).fill(0xff) },
    { kind: 'wrong type', bytes: other },
  ];
  // Header fields: the 16- and 32-bit words in the first 16 bytes set to their largest values (counts, sizes, offsets).
  for (let at = 0; at < Math.min(16, n); at += 2) out.push({ kind: `0xffff at ${at}`, bytes: put(src, at, 0xffff, 2) });
  for (let at = 0; at < Math.min(16, n); at += 4) out.push({ kind: `0x7fffffff at ${at}`, bytes: put(src, at, 0x7fffffff, 4) });
  return out;
}

/** A format's declared count, length or offset field: its little-endian [offset, width] (negative counts from the end). */
export type Field = [at: number, width: 2 | 3 | 4];

/** Each declared field set to zero, one past the file's length, and its largest value. */
export function declared(src: Uint8Array, fields: Field[]): Mutant[] {
  return fields.flatMap(([at, width]) => {
    const p = at < 0 ? src.length + at : at;
    const max = 2 ** (8 * width) - 1;
    return [0, Math.min(src.length + 1, max), max].map((v) => ({ kind: `field ${at} = ${v}`, bytes: put(src, p, v, width) }));
  });
}

/** returned: no error. clear: a plain Error with a message. bad: a RangeError/TypeError or a message from deep
 * inside. slow: over the time limit. memory: the heap grew past the limit. */
export type Verdict = 'returned' | 'clear' | 'bad' | 'slow' | 'memory';
const NATIVE =
  /bounds of the DataView|typed array|Cannot read|not iterable|is not a function|Invalid array length|allocation failed|Offset is outside|out of range|Maximum call stack|^undefined$|^null$/i;

export interface Outcome {
  verdict: Verdict;
  ms: number;
  message: string;
}

/** Runs `read` on bytes and classifies it. A hang inside synchronous code can't be stopped in-process: vitest's test
 * timeout reports it, and `npm run fuzz:files` (a child process per case) finds such cases safely. */
export async function classify(read: () => unknown, limitMs: number, heapLimit = 64 << 20): Promise<Outcome> {
  const before = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  let verdict: Verdict = 'returned';
  let message = '';
  try {
    await read();
  } catch (e) {
    const err = e as Error;
    message = `${err?.name}: ${String(err?.message ?? e)}`;
    const plain = err instanceof Error && !(err instanceof RangeError) && !(err instanceof TypeError);
    verdict = plain && err.message.trim() !== '' && !NATIVE.test(err.message) ? 'clear' : 'bad';
  }
  const ms = performance.now() - t0;
  if (ms > limitMs) verdict = 'slow';
  if (process.memoryUsage().heapUsed - before > heapLimit) verdict = 'memory';
  return { verdict, ms, message };
}
