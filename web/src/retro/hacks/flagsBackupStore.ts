// FLAGS.BAK shares the desk's existing cdrive store. Its existence check and conditional write
// must use one transaction across tabs, and only transaction completion confirms a saved file.
export class BackupReadError extends Error {
  constructor(cause: unknown) {
    super('Could not read FLAGS.BAK', { cause });
  }
}

const KEY = 'FLAGSBAK';
let dbPromise: Promise<IDBDatabase> | undefined;
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('gamemaker-desk', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('cdrive')) request.result.createObjectStore('cdrive');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    dbPromise = undefined;
    throw error;
  });
  return dbPromise;
}

async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, result: (value: T) => void, fail: (error: unknown) => void) => void,
): Promise<T> {
  const connection = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = connection.transaction('cdrive', mode);
    let result: T;
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(tx.error ?? new DOMException('Backup transaction aborted', 'AbortError'));
    const fail = (error: unknown) => {
      reject(error);
      tx.abort();
    };
    try {
      run(
        tx.objectStore('cdrive'),
        (value) => {
          result = value;
        },
        fail,
      );
    } catch (error) {
      fail(error);
    }
  });
}

export const backupStore = {
  async load(): Promise<string | undefined> {
    try {
      return await transaction<string | undefined>('readonly', (store, result) => {
        const request = store.get(KEY);
        request.onsuccess = () => result(request.result as string | undefined);
      });
    } catch (error) {
      throw new BackupReadError(error);
    }
  },
  async save(text: string): Promise<void> {
    await transaction<void>('readwrite', (store, result) => {
      store.put(text, KEY);
      result();
    });
  },
  async keep(text: string, force: boolean): Promise<{ saved: boolean; text: string }> {
    // Open failures also leave existence unknown; let a later command retry the connection.
    await db().catch((error: unknown) => {
      throw new BackupReadError(error);
    });
    return transaction('readwrite', (store, result, fail) => {
      let request: IDBRequest;
      try {
        request = store.get(KEY);
      } catch (error) {
        fail(new BackupReadError(error));
        return;
      }
      request.onerror = () => fail(new BackupReadError(request.error));
      request.onsuccess = () => {
        try {
          const previous = request.result as string | undefined;
          // DEL writes an empty string; it is still an absent file, as in earlier versions.
          if (previous && !force) result({ saved: false, text: previous });
          else {
            store.put(text, KEY);
            result({ saved: true, text });
          }
        } catch (error) {
          fail(error);
        }
      };
    });
  },
};
