// FLAGS /BACKUP and /RESTORE: the browser state FLAGS changes, kept as C:\DOS\FLAGS.BAK (a text
// file in the desk PC's own IndexedDB record, so DIR, TYPE and DEL see it) and put back on request.
// A change made while no FLAGS.BAK exists takes one first, so testing never loses real progress.
import { backupStore } from './flagsBackupStore';
import { snapshotAchievements, replaceAchievements, parseRecord, type AchievementRecord } from '../../achievements/store';
import { setDeskClock } from '../dos/deskClock';
import { accountSnapshot, BBS_ACCOUNT_KEY, restoreAccount } from '../bbs/ratio';
import { BACKUP_KEYS } from './flagsBackupKeys';
import { COURIER_KEY, courierSnapshot, restoreCourier } from '../../courier/courierStore';
import { file, type DosNode } from '../dos/vfs';

export const BAK_NAME = 'FLAGS.BAK';
const HEADER = 'FLAGS.BAK 1  (FLAGS /RESTORE puts this back; DEL deletes it)';

interface Bak {
  at: number;
  local: Record<string, string>;
  ach: AchievementRecord;
}

export async function readBak(): Promise<string | null> {
  return (await backupStore.load()) || null;
}

export async function writeBak(text: string | null): Promise<void> {
  await backupStore.save(text ?? '');
}

/** Create or refuse against current storage in one transaction; report only its committed result. */
export async function keepBak(force = false): Promise<{ saved: boolean; text: string }> {
  return backupStore.keep(await makeBak(), force);
}

function snapshotValue(key: string): string | null {
  if (key === BBS_ACCOUNT_KEY) return accountSnapshot();
  if (key === COURIER_KEY) return courierSnapshot();
  return localStorage.getItem(key);
}

/** The state as FLAGS.BAK text; any unreadable input rejects the entire snapshot. */
export async function makeBak(at = Date.now()): Promise<string> {
  const local: Record<string, string> = {};
  for (const k of BACKUP_KEYS) {
    const v = snapshotValue(k);
    if (v !== null) local[k] = v;
  }
  const bak: Bak = { at, local, ach: await snapshotAchievements() };
  return `${HEADER}\r\n${JSON.stringify(bak)}\r\n`;
}

/** About 300 years either way: far past any real TIME or DATE, far inside what a Date holds. */
const MAX_CLOCK_OFFSET_MS = 1e13;

/** The backup in `text`, or undefined when it isn't one of ours. */
export function parseBak(text: string | null): Bak | undefined {
  if (!text || !/^FLAGS\.BAK 1(?!\d)/.test(text)) return undefined;
  try {
    const o = JSON.parse(text.split(/\r?\n/)[1] ?? '') as Partial<Bak>;
    if (typeof o.at !== 'number' || !o.local || typeof o.local !== 'object' || Array.isArray(o.local)) return undefined;
    const local: Record<string, string> = {};
    for (const k of BACKUP_KEYS) if (typeof o.local[k] === 'string') local[k] = o.local[k];
    // A hand-edited clock offset must leave the room a real date (Date holds only ±8.64e15 ms).
    if ('gm-desk-clock' in local && !(Math.abs(Number(local['gm-desk-clock'])) <= MAX_CLOCK_OFFSET_MS)) delete local['gm-desk-clock'];
    return { at: o.at, local, ach: parseRecord(new TextEncoder().encode(JSON.stringify(o.ach ?? {}))) };
  } catch {
    return undefined;
  }
}

const EVENTS = ['gm-eggs-changed', 'gm-tin-hearts-changed', 'gm-score-trophies-changed', 'gm-desk-clock', 'course-grades-changed', 'gm-chicken-changed'];

/** Attempts every kept key and reports whether all localStorage writes succeeded. */
export async function restoreBak(bak: Bak): Promise<boolean> {
  let restored = true;
  for (const k of BACKUP_KEYS) {
    if (k === COURIER_KEY || k === BBS_ACCOUNT_KEY) continue; // these owners replace their visit-only records too
    try {
      if (k in bak.local) localStorage.setItem(k, bak.local[k]);
      else localStorage.removeItem(k);
    } catch {
      restored = false;
    }
  }
  if (!restoreAccount(bak.local[BBS_ACCOUNT_KEY] ?? null)) restored = false;
  const offset = Number(bak.local['gm-desk-clock']);
  if (!setDeskClock(new Date(Date.now() + (Number.isFinite(offset) ? offset : 0)))) restored = false;
  await replaceAchievements(bak.ach);
  if (!restoreCourier(bak.local[COURIER_KEY] ?? null)) restored = false;
  if (typeof window !== 'undefined') for (const e of EVENTS) window.dispatchEvent(new Event(e));
  return restored;
}

/** C:\DOS\FLAGS.BAK for DIR and TYPE, once one is made. */
export async function flagsBakNodes(): Promise<DosNode[]> {
  const text = await readBak();
  if (!text) return [];
  const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0) & 255);
  return [file(BAK_NAME, bytes.length, { read: async () => bytes, remove: () => writeBak(null) })];
}
