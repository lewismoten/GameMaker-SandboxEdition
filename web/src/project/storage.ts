// IndexedDB persistence: editor projects (whole game directories) and per-game
// "save data" overlays (high scores, saved games, recordings written while playing).
// This stands in for the DOS disk the original Game-Maker read and wrote; it is not a port.
//
// Database "gamemaker-web", version 1, two object stores:
//   projects: ProjectRecord rows keyed by their `id`.
//   saves: one object per game id mapping file name -> bytes (out-of-line keys).
import type { Delta } from '@lewismoten/gamemaker-sandbox-tools/delta';
import { GameFiles } from './files';
import type { Companion } from './companion';
import { recoverRecord, type Damage } from './recover';
import { repairedTitle } from './importedTitle';
import { DAMAGED_SUFFIX, isDamagedCopy, originalOf, redundantCopies, sameStoredValue } from './damagedCopies';

const DB_NAME = 'gamemaker-web';
const DB_VERSION = 1;
const PROJECTS = 'projects';
const SAVES = 'saves';

export interface ProjectRecord {
  id: string;
  name: string;
  /** File name of the project's main .gam file within `files`. */
  gam: string;
  /** Date.now() of the last save; the project list is sorted newest first. */
  updated: number;
  /** The whole game directory: file name -> contents. */
  files: Record<string, Uint8Array>;
  /** Editor-only extras (companion.ts): never one of the game's files, so no export but the backup carries it. */
  companion?: Companion;
  /** The Optimize tool's checkpoints, oldest first (checkpoint.ts); never one of the game's files, so no export carries them. */
  checkpoints?: StoredCheckpoint[];
  /** The one checkpoint an earlier version kept, whole; read once into `checkpoints`. */
  checkpoint?: LegacyCheckpoint;
}

/** A checkpoint: a stamp of the whole game, stored as what changed since the one before it (delta.ts), like a commit. */
export interface StoredCheckpoint {
  id: string;
  name: string;
  /** Date.now() when it was made. */
  made: number;
  /** A release label the person gave it, if any. */
  tag?: string;
  /** Changes since the previous checkpoint (all files, for the first). */
  delta: Delta;
  companion?: Companion;
}

/** The single checkpoint of earlier versions: every file whole. */
export interface LegacyCheckpoint {
  name: string;
  made: number;
  files: Record<string, Uint8Array>;
  companion?: Companion;
}

let dbPromise: Promise<IDBDatabase> | undefined;

// Opens the database once and shares the connection; a first open creates the stores.
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(PROJECTS)) d.createObjectStore(PROJECTS, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(SAVES)) d.createObjectStore(SAVES);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function request<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
  read?: (value: T, store: IDBObjectStore) => T,
): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const tx = d.transaction(store, mode);
        const req = run(tx.objectStore(store));
        let result: T;
        req.onsuccess = () => {
          try {
            result = read ? read(req.result, tx.objectStore(store)) : req.result;
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
        req.onerror = () => reject(req.error);
      }),
  );
}

// Read and name-only put share a transaction: a concurrent rename cannot be overwritten.
// No schema bump, DOS file rewrite, timestamp change, or damage-backup modification.
function repairName<T extends ProjectRecord | undefined>(row: T, store: IDBObjectStore): T {
  if (!row || typeof row !== 'object' || typeof row.id !== 'string' || isDamagedCopy(row.id)) return row;
  const name = repairedTitle(row);
  if (!name) return row;
  const next = { ...row, name };
  store.put(next);
  return next;
}

type Summary = Omit<ProjectRecord, 'files'>;

// every stored record that has an id, files and all
async function allRecords(): Promise<ProjectRecord[]> {
  return (
    await request<ProjectRecord[]>(
      PROJECTS,
      'readwrite',
      (s) => s.getAll(),
      (rows, s) => rows.map((r) => repairName(r, s)),
    )
  ).filter((r) => r && typeof r === 'object' && typeof r.id === 'string');
}

const summaries = (rows: ProjectRecord[]): Summary[] => rows.map(({ files: _files, ...rest }) => rest).sort((a, b) => b.updated - a.updated);

/**
 * Project summaries without their files, newest first. getAll() still loads the files, then drops
 * them. The kept copies of damaged saves are not games of their own: see listDamagedCopies.
 */
export async function listProjects(): Promise<Summary[]> {
  return summaries((await allRecords()).filter((r) => !isDamagedCopy(r.id)));
}

/** The kept copies of damaged saves, newest first (the home page's "Damaged copies…" lists them). */
export async function listDamagedCopies(): Promise<Summary[]> {
  return summaries((await allRecords()).filter((r) => isDamagedCopy(r.id)));
}

/** Moves the raw copy to a fresh game ID. Concurrent restores see the copy only once. */
export async function restoreDamagedCopy(copyId: string): Promise<boolean> {
  if (!isDamagedCopy(copyId)) return false;
  const d = await db();
  return new Promise<boolean>((resolve, reject) => {
    const tx = d.transaction(PROJECTS, 'readwrite');
    const store = tx.objectStore(PROJECTS);
    const get = store.get(copyId) as IDBRequest<ProjectRecord | undefined>;
    get.onsuccess = () => {
      if (!get.result) return;
      store.add({ ...get.result, id: newId() });
      store.delete(copyId);
    };
    tx.oncomplete = () => resolve(get.result !== undefined);
    tx.onabort = () => reject(tx.error);
  });
}

let pruned: Promise<number> | undefined;

/**
 * Deletes each kept damaged copy that holds nothing its original lacks (damagedCopies.ts says
 * when), once a page load; resolves to how many went. Never throws: a copy that can't be checked stays.
 */
export function pruneDamagedCopies(): Promise<number> {
  return (pruned ??= pruneNow());
}

async function pruneNow(): Promise<number> {
  try {
    const gone = redundantCopies(await allRecords());
    for (const id of gone) await request(PROJECTS, 'readwrite', (s) => s.delete(id));
    return gone.length;
  } catch {
    return 0;
  }
}

/**
 * A stored project with every intact file. A damaged piece (recover.ts) is left out and listed
 * in `damage`. `keepCopy` (only the editor opening the game passes it): the record as it was
 * stored is first kept whole under a separate ID, so nothing the person might still want is
 * overwritten by the next autosave. A listing, preview or check never makes a copy.
 */
export async function loadProject(
  id: string,
  o: { keepCopy?: boolean } = {},
): Promise<{ record: ProjectRecord; files: GameFiles; damage: Damage[] } | undefined> {
  const raw = await loadRecord(id);
  if (raw === undefined || raw === null) return undefined;
  const { record, files, damage } = recoverRecord(id, raw);
  if (o.keepCopy && damage.length && !isDamagedCopy(id)) await keepDamagedCopy(id, raw, record.name);
  return { record, files, damage };
}

// Match or add the raw snapshot in one transaction so simultaneous opens keep just one copy.
async function keepDamagedCopy(id: string, raw: ProjectRecord, name: string): Promise<void> {
  const firstId = id + DAMAGED_SUFFIX;
  const copy = { ...raw, name: `${name} (damaged copy)` };
  await request<ProjectRecord[]>(
    PROJECTS,
    'readwrite',
    (s) => s.getAll(IDBKeyRange.bound(firstId, firstId + '\uffff')),
    (rows, s) => {
      const copies = rows.filter((r) => originalOf(r.id) === id);
      if (!copies.some((r) => sameStoredValue(r, { ...copy, id: r.id }, true))) {
        const used = new Set(copies.map((r) => r.id));
        let copyId = firstId;
        while (used.has(copyId)) copyId += DAMAGED_SUFFIX;
        s.add({ ...copy, id: copyId });
      }
      return rows;
    },
  );
}

/**
 * Stores a project. `companion` undefined keeps the one stored already (many callers only
 * know the files), so the record is read and written in one transaction.
 */
export async function saveProject(id: string, name: string, gam: string, files: GameFiles, companion?: Companion): Promise<void> {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(PROJECTS, 'readwrite');
    const store = tx.objectStore(PROJECTS);
    const next: ProjectRecord = { id, name, gam, updated: Date.now(), files: Object.fromEntries(files.entries()) };
    const get = store.get(id);
    get.onsuccess = () => store.put(withCompanion(next, get.result as ProjectRecord | undefined, companion));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** The record to store: the given companion, else the stored one, else none; the stored checkpoints always stay. */
export function withCompanion(next: ProjectRecord, stored: ProjectRecord | undefined, companion?: Companion): ProjectRecord {
  const c = companion ?? stored?.companion;
  let out = c ? { ...next, companion: c } : next;
  if (stored?.checkpoints) out = { ...out, checkpoints: stored.checkpoints };
  if (stored?.checkpoint) out = { ...out, checkpoint: stored.checkpoint };
  return out;
}

/** The project's stored record. */
export async function loadRecord(id: string): Promise<ProjectRecord | undefined> {
  return request<ProjectRecord | undefined>(PROJECTS, 'readwrite', (s) => s.get(id), repairName);
}

/** Project IDs only, so a shelf listing reads file bytes only for a possible duplicate. */
export async function savedProjectIds(): Promise<Set<IDBValidKey>> {
  return new Set(await request(PROJECTS, 'readonly', (s) => s.getAllKeys()));
}

/** Compares the raw saved record, including its bytes and checkpoints, without repairing or writing it. */
export async function matchesSavedRecord(record: ProjectRecord): Promise<boolean> {
  const saved = await request<ProjectRecord | undefined>(PROJECTS, 'readonly', (s) => s.get(record.id));
  return sameStoredValue(saved, record, true);
}

/**
 * Changes only the stored project's companion: `change` gets the companion stored now and returns
 * the one to keep, read and written in one transaction, so files another tab saved meanwhile stay.
 * Resolves to what was kept, or undefined when the project is gone.
 */
export async function updateCompanion(id: string, change: (stored: Companion | undefined) => Companion): Promise<Companion | undefined> {
  const d = await db();
  return new Promise<Companion | undefined>((resolve, reject) => {
    const tx = d.transaction(PROJECTS, 'readwrite');
    const store = tx.objectStore(PROJECTS);
    const get = store.get(id);
    let kept: Companion | undefined;
    get.onsuccess = () => {
      const rec = get.result as ProjectRecord | undefined;
      if (!rec || typeof rec !== 'object') return;
      kept = change(rec.companion);
      store.put({ ...rec, companion: kept });
    };
    tx.oncomplete = () => resolve(kept);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Updates the project's checkpoints in one transaction (none: removes them, and the old single one), leaving the rest of its record as it is. */
export async function updateCheckpoints(id: string, update: (record: ProjectRecord) => StoredCheckpoint[]): Promise<StoredCheckpoint[]> {
  const d = await db();
  return new Promise<StoredCheckpoint[]>((resolve, reject) => {
    const tx = d.transaction(PROJECTS, 'readwrite');
    const store = tx.objectStore(PROJECTS);
    let checkpoints: StoredCheckpoint[];
    const get = store.get(id);
    get.onsuccess = () => {
      const rec = repairName(get.result as ProjectRecord | undefined, store);
      if (!rec) return reject(new Error('The game is not saved yet'));
      try {
        checkpoints = update(rec);
      } catch (error) {
        reject(error);
        tx.abort();
        return;
      }
      const { checkpoint: _old, checkpoints: _list, ...rest } = rec;
      store.put(checkpoints.length ? { ...rest, checkpoints } : rest);
    };
    tx.oncomplete = () => resolve(checkpoints);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Restores the whole record. IndexedDB rejects the insert if another save already occupies its ID. */
export async function addRecord(record: ProjectRecord): Promise<void> {
  await request(PROJECTS, 'readwrite', (s) => s.add(record));
}

export async function deleteProject(id: string): Promise<void> {
  await request(PROJECTS, 'readwrite', (s) => s.delete(id));
}

/** Save files, with an absent record empty and storage failures thrown (for safe snapshots). */
export async function readSaveData(gameId: string): Promise<Record<string, Uint8Array>> {
  return (await request<Record<string, Uint8Array> | undefined>(SAVES, 'readonly', (s) => s.get(gameId))) ?? {};
}

/** Files a game wrote while being played (high scores, saves); unreadable storage falls back to empty. */
export async function loadSaveData(gameId: string): Promise<Record<string, Uint8Array>> {
  try {
    return await readSaveData(gameId);
  } catch {
    return {};
  }
}

/** Fired on window after writeSaveFile stores a file (a saved game can hold a felt egg). */
export const SAVES_CHANGED = 'gm-saves-changed';

/**
 * Adds or replaces one save file by rewriting the game's whole save record (read, change,
 * put in one readwrite transaction). Failures are logged so play goes on, unless the caller
 * requires a committed write with throwOnError.
 */
export function writeSaveFile(gameId: string, name: string, bytes: Uint8Array, o: { quiet?: boolean; throwOnError?: boolean } = {}): Promise<void> {
  return storeSaveFile(gameId, name, bytes, o.quiet, o.throwOnError);
}

/** IndexedDB serializes readwrite transactions across tabs; read and merge inside that lock. */
async function changeSaveData(gameId: string, change: (current: Record<string, Uint8Array>) => Record<string, Uint8Array>): Promise<void> {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(SAVES, 'readwrite');
    const store = tx.objectStore(SAVES);
    const get = store.get(gameId);
    get.onsuccess = () => {
      const next = change((get.result as Record<string, Uint8Array> | undefined) ?? {});
      if (Object.keys(next).length) store.put(next, gameId);
      else store.delete(gameId);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// quiet: no SAVES_CHANGED (the achievements' record is no game's save; an open Saves & scores need not reload)
async function storeSaveFile(gameId: string, name: string, bytes: Uint8Array, quiet = false, throwOnError = false): Promise<void> {
  // Node tests have neither a browser window nor a disk to persist to. Browser failures
  // (including a browser without IndexedDB) still reach the warning below.
  if (typeof window === 'undefined' && typeof indexedDB === 'undefined') return;
  try {
    await changeSaveData(gameId, (current) => ({ ...current, [name]: bytes }));
    if (!quiet && typeof window !== 'undefined') window.dispatchEvent(new Event(SAVES_CHANGED));
  } catch (e) {
    if (throwOnError) throw e;
    console.warn('Could not store save data', e);
  }
}

/**
 * Replaces a game's whole save record (restoring a backup, deleting a slot): files left out
 * are gone afterwards. Fires SAVES_CHANGED. Unlike writeSaveFile, failures are thrown.
 */
export async function replaceSaveData(gameId: string, files: Record<string, Uint8Array>): Promise<void> {
  await changeSaveData(gameId, () => ({ ...files }));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SAVES_CHANGED));
}

/** A random id; falls back to time + random when crypto.randomUUID is missing (insecure contexts). */
export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
