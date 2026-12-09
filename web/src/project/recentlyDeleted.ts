// Recently deleted: a game deleted from the home page is kept for 7 days (its whole record: files,
// companion and checkpoints), so it can be brought back exactly as it was or emptied for good.
// Kept in an IndexedDB database of its own ("gamemaker-recently-deleted", store "deleted"), not in
// "gamemaker-web", like the save backups (project/saveData/backups.ts): no version change to wait on.
// A copy of a secret game is kept too, but is listed only while what reveals that game is open
// (project/secretGames.ts), and is counted and emptied silently otherwise. No DOM.
import { newId, type ProjectRecord } from './storage';
import { isOldSecret, secretVisible } from './secretGames';

export const KEEP_MS = 7 * 24 * 3600 * 1000;

export interface DeletedGame {
  /** The project's id, which it comes back under. */
  id: string;
  /** Identifies this deletion if the same game is shelved again. Older entries use deletedAt. */
  entryId?: string;
  /** Set while a normal Delete still has to remove the live record. Kept in the listing metadata. */
  deleting?: boolean;
  name: string;
  /** Date.now() when deleted. */
  deletedAt: number;
  /** The size of its files. */
  bytes: number;
  /** The whole record as stored (files, companion, checkpoints, its last-saved time). */
  record: ProjectRecord;
  /** The catalog game it began as a copy of, and whether it was listed under Imported, and its import's batch. */
  origin?: string;
  imported: boolean;
  batch?: string;
}

/** Shelf rows without the saved files, companion or checkpoints. */
export type DeletedSummary = Omit<DeletedGame, 'record'>;

/** Where deleted games are kept (IndexedDB here; a Map in the tests). */
export interface DeletedStore {
  all(): Promise<DeletedSummary[]>;
  get(id: string): Promise<DeletedGame | undefined>;
  purge(now: number): Promise<void>;
  clear(): Promise<void>;
  put(g: DeletedGame): Promise<void>;
  finishDelete(id: string, entryId: string): Promise<void>;
  /** When given a shelf entry, leave a later deletion of the same game alone. */
  remove(id: string, expected?: DeletedSummary): Promise<boolean>;
}

/** Days left before it is emptied (at least 1 while it is still kept). */
export function daysLeft(g: DeletedSummary, now = Date.now()): number {
  return Math.max(1, Math.ceil((g.deletedAt + KEEP_MS - now) / 86_400_000));
}

/** The game's size: its files together. */
export const bytesOf = (record: Pick<ProjectRecord, 'files'>): number => Object.values(record.files ?? {}).reduce((sum, b) => sum + b.length, 0);

function summary({ record: _record, ...metadata }: DeletedGame): DeletedSummary {
  return metadata;
}

/** Keeps a deleted game (and empties the ones whose week is up). */
export async function keepDeleted(store: DeletedStore, g: Omit<DeletedGame, 'bytes' | 'deletedAt' | 'name'>, now = Date.now()): Promise<void> {
  await store.put({ ...g, entryId: g.entryId ?? newId(), name: g.record.name, deletedAt: now, bytes: bytesOf(g.record) });
  await store.purge(now);
}

/**
 * The games to list, newest first: a copy of a secret game only while `open` (the gates of
 * secretGames.ts that are open) shows it.
 */
export async function listDeleted(store: DeletedStore, open: number, now = Date.now()): Promise<DeletedSummary[]> {
  const shown = (g: DeletedSummary) => !g.origin || !isOldSecret(g.origin) || secretVisible(g.origin, open);
  await store.purge(now);
  return (await store.all()).filter(shown).sort((a, b) => b.deletedAt - a.deletedAt);
}

/** Forgets a game without restoring it (it was brought back another way). */
export async function discardDeleted(store: DeletedStore, id: string): Promise<void> {
  await store.remove(id);
}

/** Brings a game back: `put` writes its record as it was; the shelf then lets it go. Undefined when it isn't kept. */
export async function restoreDeleted(store: DeletedStore, id: string, put: (g: DeletedGame) => Promise<void>): Promise<DeletedGame | undefined> {
  const g = await store.get(id);
  if (!g) return undefined;
  await put(g);
  await store.remove(id, g);
  return g;
}

/** Empties the whole shelf now, the hidden ones too. */
export async function emptyDeleted(store: DeletedStore): Promise<void> {
  await store.clear();
}

const DB_NAME = 'gamemaker-recently-deleted';
const STORE = 'deleted';
const METADATA = 'metadata';
let dbPromise: Promise<IDBDatabase> | undefined;

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
      const metadata = d.createObjectStore(METADATA, { keyPath: 'id' });
      metadata.createIndex('deletedAt', 'deletedAt');
      // Read old records only once, during the v1 upgrade, to fill the small listing store.
      const cursor = req.transaction!.objectStore(STORE).openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        const g = row.value as DeletedGame;
        if (g && typeof g.id === 'string' && g.record) metadata.put(summary(g));
        row.continue();
      };
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => {
        d.close();
        dbPromise = undefined;
      };
      resolve(d);
    };
    req.onerror = () => {
      dbPromise = undefined;
      reject(req.error);
    };
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, go: (tx: IDBTransaction) => () => T): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const tx = d.transaction([STORE, METADATA], mode);
        const result = go(tx);
        tx.oncomplete = () => resolve(result());
        tx.onerror = tx.onabort = () => reject(tx.error);
      }),
  );
}

/** A delayed restore must never change a new shelf entry created by another tab. */
function changeEntry(id: string, expected: string | number | undefined, change: (tx: IDBTransaction, current: DeletedSummary) => void): Promise<boolean> {
  return run('readwrite', (tx) => {
    const req = tx.objectStore(METADATA).get(id) as IDBRequest<DeletedSummary | undefined>;
    let changed = false;
    req.onsuccess = () => {
      const current = req.result;
      if (!current || (expected !== undefined && (current.entryId ?? current.deletedAt) !== expected)) return;
      change(tx, current);
      changed = true;
    };
    return () => changed;
  });
}

/** The browser's own shelf: records and metadata change in the same transaction. */
export const browserShelf: DeletedStore = {
  all: () =>
    run('readonly', (tx) => {
      const req = tx.objectStore(METADATA).getAll() as IDBRequest<DeletedSummary[]>;
      return () => req.result;
    }),
  get: (id) =>
    run('readonly', (tx) => {
      const req = tx.objectStore(STORE).get(id) as IDBRequest<DeletedGame | undefined>;
      const metadata = tx.objectStore(METADATA).get(id) as IDBRequest<DeletedSummary | undefined>;
      return () => req.result && (metadata.result?.deleting ? { ...req.result, deleting: true } : req.result);
    }),
  put: (g) =>
    run('readwrite', (tx) => {
      const { deleting: _deleting, ...snapshot } = g;
      tx.objectStore(STORE).put(snapshot);
      tx.objectStore(METADATA).put(summary(g));
      return () => undefined;
    }),
  finishDelete: async (id, entryId) => {
    await changeEntry(id, entryId, (tx, metadata) => tx.objectStore(METADATA).put({ ...metadata, deleting: false }));
  },
  remove: (id, expected) =>
    changeEntry(id, expected?.entryId ?? expected?.deletedAt, (tx) => {
      tx.objectStore(STORE).delete(id);
      tx.objectStore(METADATA).delete(id);
    }),
  purge: (now) =>
    run('readwrite', (tx) => {
      const metadata = tx.objectStore(METADATA);
      const req = metadata.index('deletedAt').openKeyCursor(IDBKeyRange.upperBound(now - KEEP_MS));
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        tx.objectStore(STORE).delete(cursor.primaryKey);
        metadata.delete(cursor.primaryKey);
        cursor.continue();
      };
      return () => undefined;
    }),
  clear: () =>
    run('readwrite', (tx) => {
      tx.objectStore(STORE).clear();
      tx.objectStore(METADATA).clear();
      return () => undefined;
    }),
};
