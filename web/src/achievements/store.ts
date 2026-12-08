// Achievements: what has been done on this site (made a game, played one, dialed the BBS…),
// shared by the web pages and the 1994 desk. Kept in the same IndexedDB save store as the
// games' high scores and saved games (project/storage.ts), under the save id SAVE_ID as one
// small JSON file, written through writeSaveFile's per-game queue so unlocks never overlap.
// PLAYGAME never sees it.
//
// unlockAchievement(id) and progress(id, n, of) are cheap and idempotent: the record is kept
// in memory once read, a call that changes nothing writes nothing, and calls made before the
// record is read are held and applied once it is. Each change fires ACHIEVEMENTS_CHANGED on
// window (and tells other tabs over a BroadcastChannel); a new unlock also fires
// ACHIEVEMENT_UNLOCKED with { id } for the toast. The catalog (every achievement's text) is
// read with the record, so a page that unlocks nothing early doesn't load it up front.
import { touring } from '../tour/tourPages';
import { loadSaveData, readSaveData, writeSaveFile } from '../project/storage';
import type { Achievement } from './catalog';
import { clearGrades } from './courseGrades';
import { clearHonorDates } from './honorDates';
import { laterMark, parseMark, snapshotSaves, type ResetMark } from './resetMark';

export const SAVE_ID = 'site:achievements';
export const FILE = 'achievements.json';
export const ACHIEVEMENTS_CHANGED = 'gm-achievements-changed';
/** A CustomEvent with detail { id } for each new unlock. */
export const ACHIEVEMENT_UNLOCKED = 'gm-achievement-unlocked';

export interface AchievementRecord {
  /** id -> Date.now() of the unlock. */
  unlocked: Record<string, number>;
  /** id -> how far along ("3 of 24"). */
  progress: Record<string, { n: number; of: number }>;
  /** id -> the things counted toward it (games played, editors used), for counts derived later. */
  sets: Record<string, string[]>;
  /** The last Reset: what the saves held then, so finds and scores from before it don't count again (resetMark.ts). */
  reset?: ResetMark;
}

const emptyRecord = (): AchievementRecord => ({ unlocked: {}, progress: {}, sets: {} });

/** The record read back from its file; anything malformed is dropped. */
export function parseRecord(bytes: Uint8Array | undefined): AchievementRecord {
  const r = emptyRecord();
  if (!bytes) return r;
  try {
    const o = JSON.parse(new TextDecoder().decode(bytes));
    for (const [k, v] of Object.entries(o?.unlocked ?? {})) if (typeof v === 'number') r.unlocked[k] = v;
    for (const [k, v] of Object.entries<{ n?: unknown; of?: unknown }>(o?.progress ?? {}))
      if (typeof v?.n === 'number' && typeof v?.of === 'number') r.progress[k] = { n: v.n, of: v.of };
    for (const [k, v] of Object.entries(o?.sets ?? {})) if (Array.isArray(v)) r.sets[k] = v.filter((x): x is string => typeof x === 'string');
    r.reset = parseMark(o?.reset);
  } catch {
    /* a broken file starts afresh */
  }
  return r;
}

/** Two records as one (this tab's and another's): the first unlock date, the furthest progress, every item. */
export function mergeRecords(a: AchievementRecord, b: AchievementRecord): AchievementRecord {
  const r = emptyRecord();
  for (const src of [a, b]) {
    for (const [k, t] of Object.entries(src.unlocked)) r.unlocked[k] = Math.min(r.unlocked[k] ?? t, t);
    for (const [k, p] of Object.entries(src.progress)) {
      const q = r.progress[k];
      r.progress[k] = !q || p.n > q.n || (p.n === q.n && p.of > q.of) ? { ...p } : q;
    }
    for (const [k, s] of Object.entries(src.sets)) r.sets[k] = [...new Set([...(r.sets[k] ?? []), ...s])];
  }
  // the later reset stands: a restored older backup brings back what it holds, but does not lift the cutoff
  r.reset = laterMark(a.reset, b.reset);
  return r;
}

let record: AchievementRecord | undefined;
/** The catalog's lookup, there once the record is (loadAchievements reads both). */
let byId: ((id: string) => Achievement | undefined) | undefined;
let loading: Promise<AchievementRecord> | undefined;
/** Changes asked for before the record was read. */
let held: ((r: AchievementRecord) => boolean)[] = [];
let channel: BroadcastChannel | undefined;
// eslint-disable-next-line no-console -- development only
const devLog = (...a: unknown[]) => import.meta.env?.DEV && console.info('[achievements]', ...a);

function tellOthers(): void {
  try {
    channel ??= new BroadcastChannel(ACHIEVEMENTS_CHANGED);
    channel.postMessage('changed');
  } catch {
    /* no BroadcastChannel */
  }
}

/** Reads the record once (later calls share it). */
export function loadAchievements(): Promise<AchievementRecord> {
  if (record) return Promise.resolve(record);
  loading ??= Promise.all([
    loadSaveData(SAVE_ID)
      .then((files) => parseRecord(files[FILE]))
      .catch(() => emptyRecord()),
    import('./catalog'),
  ]).then(([r, catalog]) => {
    byId = catalog.achievementById;
    record = r;
    const changes = held;
    held = [];
    const before = new Set(Object.keys(r.unlocked));
    if (changes.map((f) => f(r)).some(Boolean)) commit(before);
    return r;
  });
  return loading;
}

/** The record as last read, or undefined before it is. */
export const currentAchievements = (): AchievementRecord | undefined => record;

let writing: Promise<void> = Promise.resolve();

/** A fresh, fallible storage read for backup, including this tab's changes without caching a fallback. */
export async function snapshotAchievements(): Promise<AchievementRecord> {
  await writing;
  const stored = parseRecord((await readSaveData(SAVE_ID))[FILE]);
  return record ? mergeRecords(stored, record) : stored;
}

/** Bumped by a reset, so a write queued before it doesn't merge the forgotten file back in. */
let epoch = 0;

/** Stores the record (merged with whatever another tab stored meanwhile) and says what changed. */
function commit(before: Set<string>): void {
  const mine = epoch;
  for (const id of Object.keys(record!.unlocked)) if (!before.has(id)) announceUnlock(id);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACHIEVEMENTS_CHANGED));
  writing = writing
    .then(async () => {
      const stored = parseRecord((await loadSaveData(SAVE_ID))[FILE]);
      if (!record || mine !== epoch) return;
      record = mergeRecords(stored, record);
      await writeSaveFile(SAVE_ID, FILE, new TextEncoder().encode(JSON.stringify(record)), { quiet: true });
      tellOthers();
    })
    .catch((e) => console.warn('Could not store achievements', e));
}

function announceUnlock(id: string): void {
  devLog('unlocked', id);
  if (typeof document === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ACHIEVEMENT_UNLOCKED, { detail: { id } }));
  void import('./toast').then((m) => m.showUnlock(id));
}

/** Applies a change now, or once the record is read. The change says whether it changed anything. */
function change(f: (r: AchievementRecord) => boolean): void {
  if (touring()) return;
  if (!record) {
    held.push(f);
    void loadAchievements();
    return;
  }
  const before = new Set(Object.keys(record.unlocked));
  if (f(record)) commit(before);
}

/** Whether the catalog has the id (asked inside a change, when the catalog is loaded). */
function known(id: string): boolean {
  if (byId?.(id)) return true;
  devLog('unknown achievement id', id);
  return false;
}

/** Unlocks an achievement (once: later calls do nothing). Unknown ids are ignored. */
export function unlockAchievement(id: string): void {
  if (record && Object.hasOwn(record.unlocked, id)) return;
  change((r) => {
    if (Object.hasOwn(r.unlocked, id) || !known(id)) return false;
    r.unlocked[id] = Date.now();
    const of = byId?.(id)?.of;
    if (of) r.progress[id] = { n: of, of };
    return true;
  });
}

/** How far along an achievement is ("n of of"); reaching the end unlocks it. Progress never goes back. */
export function progress(id: string, n: number, of: number): void {
  if (!(of > 0)) return;
  const p = record?.progress[id];
  if (record && p && p.n >= n && p.of === of && (n < of || Object.hasOwn(record.unlocked, id))) return;
  change((r) => {
    if (!known(id)) return false;
    const q = r.progress[id];
    let changed = false;
    // a count never drops for the same total (a heart taken away keeps the badge); a new total
    // (the catalog changed) counts afresh
    if (!q || n > q.n || of !== q.of) {
      r.progress[id] = { n: of === q?.of ? Math.max(n, q.n) : n, of };
      changed = true;
    }
    if (n >= of && !Object.hasOwn(r.unlocked, id)) {
      r.unlocked[id] = Date.now();
      changed = true;
    }
    return changed;
  });
}

/**
 * Counts `item` toward an achievement whose total is fixed in the catalog (the editors, the
 * export platforms): the set is kept, and progress is its size against the catalog's `of`. An
 * item the catalog's `items` doesn't list is ignored.
 */
export function tally(id: string, item: string): void {
  if (record?.sets[id]?.includes(item)) return;
  change((r) => {
    const a = byId?.(id);
    if (!a) return known(id); // (false, noted in development)
    if (a.items && !a.items.includes(item)) return false; // not one that counts: not kept either
    const s = (r.sets[id] ??= []);
    if (s.includes(item)) return false;
    s.push(item);
    if (a.of) {
      const n = a.items ? s.filter((x) => a.items!.includes(x)).length : s.length;
      r.progress[id] = { n: Math.min(n, a.of), of: a.of };
      if (n >= a.of && !Object.hasOwn(r.unlocked, id)) r.unlocked[id] = Date.now();
    }
    return true;
  });
}

/** Keeps an item in a set without unlocking anything (games played, walkthroughs watched). */
export function remember(key: string, item: string): Promise<string[]> {
  return new Promise((resolve) => {
    if (touring()) return resolve([...(record?.sets[key] ?? [])]); // not the visitor's doing, but never leave a caller waiting
    change((r) => {
      const s = (r.sets[key] ??= []);
      const added = !s.includes(item);
      if (added) s.push(item);
      resolve([...s]);
      return added;
    });
  });
}

/** Counts repeat events with unique tokens, so backup/tab merges retain independent events.
 * Kept bounded: achievements only need to distinguish up to `limit` events per game.
 */
export function countOccurrence(key: string, limit: number): Promise<void> {
  if (touring() || !Number.isSafeInteger(limit) || limit < 1) return Promise.resolve();
  return new Promise((resolve) => {
    change((r) => {
      const events = (r.sets[key] ??= []);
      if (events.length >= limit) {
        resolve();
        return false;
      }
      events.push(crypto.randomUUID());
      resolve();
      return true;
    });
  });
}

/** Forgets everything (the achievements page's Reset). */
export async function resetAchievements(): Promise<void> {
  await loadAchievements();
  // what the saves hold now is "before": hearts, eggs and scores read from them must not unlock again
  const reset = await snapshotSaves();
  clearGrades();
  clearHonorDates();
  held = [];
  epoch++;
  record = emptyRecord();
  record.reset = reset;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACHIEVEMENTS_CHANGED));
  writing = writing
    .then(() => writeSaveFile(SAVE_ID, FILE, new TextEncoder().encode(JSON.stringify(record)), { quiet: true }))
    .then(tellOthers)
    .catch((e) => console.warn('Could not reset achievements', e));
  await writing;
}

/**
 * Puts a whole record in place of the kept one (FLAGS.EXE's set, clear and restore): unlike a
 * change it may take unlocks away, so a merge with the stored file must not bring them back.
 * requireStored reports write failures and publishes the replacement only after commit.
 */
export async function replaceAchievements(next: AchievementRecord, o: { requireStored?: boolean } = {}): Promise<void> {
  await loadAchievements();
  held = [];
  epoch++;
  const publish = () => {
    record = next;
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACHIEVEMENTS_CHANGED));
  };
  if (!o.requireStored) publish();
  const replacement = writing.then(async () => {
    await writeSaveFile(SAVE_ID, FILE, new TextEncoder().encode(JSON.stringify(next)), { quiet: true, throwOnError: o.requireStored });
    if (o.requireStored) publish();
    tellOthers();
  });
  // Keep the queue usable after an abort while the restore caller receives its failure.
  writing = replacement.catch((e) => console.warn('Could not store achievements', e));
  await (o.requireStored ? replacement : writing);
}

/** Waits for the writes asked for so far (tests, the reset). */
export const achievementsWritten = (): Promise<void> => writing;

/** Another tab changed them: read again. */
export function listenToOtherTabs(): void {
  try {
    channel ??= new BroadcastChannel(ACHIEVEMENTS_CHANGED);
    channel.onmessage = () => {
      void loadSaveData(SAVE_ID).then((files) => {
        const stored = parseRecord(files[FILE]);
        // a reset elsewhere empties the store: follow it rather than merging back
        const newerReset = (stored.reset?.at ?? 0) > (record?.reset?.at ?? 0);
        record = !record || (!newerReset && Object.keys(stored.unlocked).length) ? mergeRecords(stored, record ?? emptyRecord()) : stored;
        window.dispatchEvent(new Event(ACHIEVEMENTS_CHANGED));
      });
    };
  } catch {
    /* no BroadcastChannel */
  }
}

/** Test only: forget the record in memory. */
export function forgetForTests(): void {
  record = undefined;
  loading = undefined;
  held = [];
  writing = Promise.resolve();
}
