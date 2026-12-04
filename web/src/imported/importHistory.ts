// A short history of recent imports, kept in this browser so a closed dialog can still be read
// later: when, from where, how many games came in, how many were left out as ones already held,
// and which failed and why. The last 20 are kept. Editor-only; never in a game's files. No DOM.
import { localJson } from './localJson';

export interface ImportRecord {
  /** Date.now() when it finished. */
  at: number;
  /** Where the games came from: "games/zark.zip", or "the files picked". */
  source: string;
  /** Games brought in. */
  added: number;
  /** Games found but left out because they were already held (not ticked). */
  skipped: number;
  /** Games that could not be imported, each with its reason. */
  failed: string[];
  /** The import was canceled part way. */
  canceled?: boolean;
}

/** How many records are kept. */
export const KEEP = 20;

/** `list` with `record` first (newest first), cut to the last KEEP. */
export function withRecord(list: ImportRecord[], record: ImportRecord): ImportRecord[] {
  return [record, ...list].slice(0, KEEP);
}

function isImportRecord(value: unknown): value is ImportRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<ImportRecord>;
  return (
    Number.isFinite(r.at) &&
    typeof r.source === 'string' &&
    Number.isSafeInteger(r.added) &&
    Number.isSafeInteger(r.skipped) &&
    Array.isArray(r.failed) &&
    r.failed.every((reason) => typeof reason === 'string') &&
    (r.canceled === undefined || typeof r.canceled === 'boolean')
  );
}

const store = localJson<unknown>('gm-import-history', () => []);

/** Fired on the page when the history changes (the home page shows or hides its Import history button). */
export const HISTORY_CHANGED = 'gm-import-history-changed';
const changed = () => (globalThis as Partial<EventTarget>).dispatchEvent?.(new Event(HISTORY_CHANGED));

/** The kept imports, newest first. */
export function importHistory(): ImportRecord[] {
  const list = store.read();
  return Array.isArray(list) ? list.filter(isImportRecord) : [];
}

/** Adds one import to the history. */
export function recordImport(record: ImportRecord): void {
  store.write(withRecord(importHistory(), record));
  changed();
}

/**
 * Forgets the history and returns what it held, for an Undo. Undefined when this browser would not
 * save the empty list, so the caller doesn't offer an Undo that would add every record a second time.
 */
export function clearImportHistory(): ImportRecord[] | undefined {
  const was = importHistory();
  if (!store.write([])) return undefined;
  changed();
  return was;
}

/**
 * Undo for a clear: puts `records` back after any imports recorded since, newest first, cut to KEEP.
 * False when this browser would not save them, so the caller can keep its Undo.
 */
export function restoreImportHistory(records: readonly ImportRecord[]): boolean {
  if (!store.write([...importHistory(), ...records].sort((a, b) => b.at - a.at).slice(0, KEEP))) return false;
  changed();
  return true;
}

/** One line for a record: "Imported 3 games, 1 already held and left out, 1 failed". */
export function recordText(r: ImportRecord): string {
  const n = (c: number, one: string, many = `${one}s`) => `${c} ${c === 1 ? one : many}`;
  const parts = [`${r.canceled ? 'Canceled: imported' : 'Imported'} ${n(r.added, 'game')}`];
  if (r.skipped) parts.push(`${r.skipped} already held and left out`);
  if (r.failed.length) parts.push(`${r.failed.length} failed`);
  return parts.join(', ');
}
