// FLAGS /BACKUP and /RESTORE: the browser state FLAGS changes, kept as C:\DOS\FLAGS.BAK (a text
// file in the desk PC's own IndexedDB record, so DIR, TYPE and DEL see it) and put back on request.
// A change made while no FLAGS.BAK exists takes one first, so testing never loses real progress.
import { backupStore } from './flagsBackupStore';
import { snapshotAchievements, replaceAchievements, type AchievementRecord } from '../../achievements/store';
import { isRecord } from '../../backup/sections/types';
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

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString);
const isProgress = (v: unknown): v is { n: number; of: number } => isRecord(v) && isNumber(v.n) && isNumber(v.of);

function isMapOf<T>(v: unknown, valid: (entry: unknown) => entry is T): v is Record<string, T> {
  return isRecord(v) && Object.values(v).every(valid);
}

/** Older records can omit maps. A present field must survive replacement in full. */
function backupAchievements(value: unknown): AchievementRecord | undefined {
  if (!isRecord(value)) return undefined;
  const { unlocked = {}, progress = {}, sets = {}, reset } = value;
  if (!isMapOf(unlocked, isNumber) || !isMapOf(progress, isProgress) || !isMapOf(sets, isStringList)) return undefined;
  if (reset === undefined) return { unlocked, progress, sets };
  if (!isRecord(reset) || !isNumber(reset.at) || Number.isNaN(new Date(reset.at).getTime())) return undefined;
  const { hearts = [], eggs = [], best = 0, total = 0, highScores } = reset;
  if (!isStringList(hearts) || !isStringList(eggs) || !isNumber(best) || best < 0 || !isNumber(total) || total < 0) return undefined;
  if (highScores !== undefined && !isMapOf(highScores, isString)) return undefined;
  return { unlocked, progress, sets, reset: { at: reset.at, hearts, eggs, best, total, ...(highScores && { highScores }) } };
}

/** The backup in `text`, or undefined when it isn't one of ours. */
export function parseBak(text: string | null): Bak | undefined {
  if (!text || !/^FLAGS\.BAK 1(?!\d)/.test(text)) return undefined;
  try {
    const o: unknown = JSON.parse(text.split(/\r?\n/)[1] ?? '');
    if (!isRecord(o) || typeof o.at !== 'number' || !isRecord(o.local)) return undefined;
    const local: Record<string, string> = {};
    for (const k of BACKUP_KEYS) {
      if (!Object.hasOwn(o.local, k)) continue;
      const value = o.local[k];
      if (typeof value !== 'string') return undefined;
      local[k] = value;
    }
    // A hand-edited clock offset must leave the room a real date (Date holds only ±8.64e15 ms).
    const clock = local['gm-desk-clock'];
    if (clock !== undefined && (!clock.trim() || !(Math.abs(Number(clock)) <= MAX_CLOCK_OFFSET_MS))) return undefined;
    const ach = backupAchievements(o.ach);
    if (ach) return { at: o.at, local, ach };
  } catch {
    return undefined;
  }
}

const EVENTS = ['gm-eggs-changed', 'gm-tin-hearts-changed', 'gm-score-trophies-changed', 'gm-desk-clock', 'course-grades-changed', 'gm-chicken-changed'];

/** Attempts every kept section and reports whether all storage writes committed. */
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
  try {
    await replaceAchievements(bak.ach, { requireStored: true });
  } catch {
    restored = false;
  }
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
