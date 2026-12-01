// Run the generated site worker against in-memory Cache Storage.
import { runInNewContext } from 'node:vm';
import { vi } from 'vitest';
import { siteWorkerSource } from '../src/siteWorker';
export const base = 'https://example.test/project/';
export function harness(version: string, options: Partial<Parameters<typeof siteWorkerSource>[0]> = {}, stores = new Map<string, Map<Request, Response>>()) {
  const key = (req: Request, ignoreSearch?: boolean) => {
    const url = new URL(req.url);
    url.hash = '';
    if (ignoreSearch) url.search = '';
    return url.href;
  };
  const asRequest = (u: string | Request) => (typeof u === 'string' ? new Request(new URL(u, base)) : u);
  const beforePut = vi.fn<(name: string, url: string) => void>();
  const claim = vi.fn(async () => {});
  const caches = {
    has: async (n: string) => stores.has(n),
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
    open: async (n: string) => {
      if (!stores.has(n)) stores.set(n, new Map());
      const store = stores.get(n)!;
      const findRequest = (req: Request, { ignoreSearch, ignoreVary }: CacheQueryOptions = {}) => {
        const url = key(req, ignoreSearch);
        for (const [saved, response] of store) {
          if (key(saved, ignoreSearch) !== url) continue;
          const vary = response.headers.get('vary');
          if (ignoreVary || !vary || vary.split(',').every((field) => saved.headers.get(field.trim()) === req.headers.get(field.trim()))) return saved;
        }
      };
      return {
        match: async (u: string | Request, options?: CacheQueryOptions) => {
          const saved = findRequest(asRequest(u), options);
          return saved && store.get(saved)?.clone();
        },
        put: async (u: string | Request, r: Response) => {
          const req = asRequest(u);
          beforePut(n, key(req));
          const saved = findRequest(req);
          if (saved) store.delete(saved);
          store.set(req, r.clone());
        },
        keys: async () => [...store.keys()],
        delete: async (u: string | Request) => {
          const saved = findRequest(asRequest(u));
          return !!saved && store.delete(saved);
        },
      };
    },
  };
  const handlers = new Map<string, (event: unknown) => void>();
  const fetcher = vi.fn(async (_request: Request): Promise<Response> => {
    throw new Error('offline');
  });
  const registration = { active: true, scope: base };
  const skipWaiting = vi.fn(async () => {});
  runInNewContext(siteWorkerSource({ version, precache: ['./', 'assets/main.js'], groups: {}, assets: ['assets/main.js'], ...options }), {
    self: {
      location: { href: base + 'sw.js' },
      registration,
      skipWaiting,
      addEventListener: (type: string, h: (event: unknown) => void) => handlers.set(type, h),
      clients: { claim },
    },
    caches,
    fetch: fetcher,
    URL,
    Request,
    Response,
    Headers,
    Set,
  });
  const lifecycle = (type: string) => new Promise<void>((resolve, reject) => handlers.get(type)!({ waitUntil: (p: Promise<void>) => p.then(resolve, reject) }));
  const request = (path: string, mode = 'cors', cache = 'default', headers: HeadersInit = {}) =>
    new Promise<Response>((resolve, reject) =>
      handlers.get('fetch')!({
        request: { url: base + path, method: 'GET', mode, cache, headers: new Headers(headers) },
        respondWith: (p: Promise<Response>) => p.then(resolve, reject),
      }),
    );
  return { registration, skipWaiting, beforePut, claim, caches, stores, handlers, fetcher, lifecycle, request };
}
