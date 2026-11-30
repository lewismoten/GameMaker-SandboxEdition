// In-memory IndexedDB for project tests. Transactions on the projects store run in creation order.
import { vi } from 'vitest';

export type ProjectRow = Record<string, unknown> & { id: string };

/** Clone stored values, including writes queued by a success handler in the same transaction. */
export function fakeProjectDb(rows: Map<string, ProjectRow>) {
  vi.stubGlobal('IDBKeyRange', { bound: (lower: string, upper: string) => ({ includes: (key: string) => lower <= key && key <= upper }) });
  let queue = Promise.resolve();
  const tx = () => {
    const t: { oncomplete?: () => void; onerror?: () => void; onabort?: () => void; error?: unknown; objectStore: () => unknown } = {
      objectStore: () => store,
    };
    const requests: (() => void)[] = [];
    const req = <T>(run: () => T) => {
      const r: { result?: T; onsuccess?: () => void } = {};
      requests.push(() => {
        r.result = structuredClone(run());
        r.onsuccess?.();
      });
      return r;
    };
    const store = {
      get: (k: string) => req(() => rows.get(k)),
      getAll: (range?: IDBKeyRange) => req(() => [...rows.values()].filter((row) => !range || range.includes(row.id))),
      put: (v: ProjectRow) => req(() => (rows.set(v.id, structuredClone(v)), v.id)),
      add: (v: ProjectRow) =>
        req(() => {
          if (rows.has(v.id)) throw new Error('Duplicate project ID');
          rows.set(v.id, structuredClone(v));
          return v.id;
        }),
      delete: (k: string) => req(() => (rows.delete(k), undefined)),
    };
    queue = queue.then(() => {
      try {
        for (const request of requests) request();
      } catch (error) {
        t.error = error;
        t.onabort?.();
        return;
      }
      t.oncomplete?.();
    });
    return t;
  };
  const db = { transaction: tx, objectStoreNames: { contains: () => true } };
  return {
    open: () => {
      const r: { result: unknown; onsuccess?: () => void } = { result: db };
      queueMicrotask(() => r.onsuccess?.());
      return r;
    },
  };
}
