// The kept copies of damaged saves (one or more `~damaged` suffixes, made when the
// editor opens a damaged game) and the rule for letting one go: a copy goes only when its
// original is still stored, reads back with no damage (recover.ts), and the copy holds nothing
// the original lacks (the same files, byte for byte; any companion or checkpoints the copy has,
// the original has as they are). Anything else stays. Pure: no IndexedDB here.
import { recoverRecord } from './recover';

/** Suffix of the id a damaged project's untouched copy is kept under. */
export const DAMAGED_SUFFIX = '~damaged';

export const isDamagedCopy = (id: string): boolean => id.endsWith(DAMAGED_SUFFIX);

/** The id of the game a kept copy was made from. */
export const originalOf = (copyId: string): string => copyId.replace(/(?:~damaged)+$/, '');

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

function bytes(value: unknown): Uint8Array | undefined {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return undefined;
}

function plain(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
}

/** Deep equality of stored values: bytes by content, arrays and plain records by their entries. */
export function sameStoredValue(a: unknown, b: unknown, exact = false, ancestors = new WeakSet<object>()): boolean {
  if (!isObject(a) || !isObject(b)) return exact ? Object.is(a, b) : a === b;
  if (exact && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (exact && ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
    // A view also keeps its offset and backing buffer when IndexedDB clones it.
    return a.byteOffset === b.byteOffset && a.byteLength === b.byteLength && sameStoredValue(a.buffer, b.buffer, true);
  }
  const x = bytes(a);
  const y = bytes(b);
  if (x || y) return !!x && !!y && x.length === y.length && x.every((v, i) => v === y[i]);
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  } else if (!plain(a) || !plain(b)) return false;
  // An unfamiliar or cyclic damaged value is safest kept as another copy.
  if (ancestors.has(a)) return false;
  ancestors.add(a);
  const ka = Object.keys(a);
  const equal =
    ka.length === Object.keys(b).length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameStoredValue(a[k], b[k], exact, ancestors));
  ancestors.delete(a);
  return equal;
}

/** True when the copy holds nothing that its stored original lacks, and the original reads back clean. */
export function holdsNothingExtra(copy: unknown, original: unknown, originalId: string): boolean {
  if (!isObject(copy) || !isObject(original)) return false;
  if (recoverRecord(originalId, original).damage.length) return false;
  if (!isObject(copy.files) || !isObject(original.files)) return false;
  // the files byte-match, both ways
  if (!sameStoredValue(copy.files, original.files)) return false;
  // every other thing the copy kept (companion, checkpoints, .gam name…) the original has as it is
  for (const [k, v] of Object.entries(copy)) {
    if (k === 'id' || k === 'name' || k === 'updated' || k === 'files' || v === undefined) continue;
    if (!sameStoredValue(v, original[k])) return false;
  }
  return true;
}

/** The ids of the kept copies among `records` that can go (see the header). */
export function redundantCopies(records: readonly { id: string }[]): string[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  return records
    .filter((r) => isDamagedCopy(r.id))
    .filter((r) => {
      const original = byId.get(originalOf(r.id));
      return original !== undefined && holdsNothingExtra(r, original, originalOf(r.id));
    })
    .map((r) => r.id);
}
