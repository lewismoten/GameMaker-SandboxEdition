// The play page offline: a game whose details were never kept says so, instead of staying on "Loading…".
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('./project/files');
  vi.doUnmock('./offline/availability');
});

class El {
  children: unknown[] = [];
  style: Record<string, string> = {};
  textContent = '';
  attrs: Record<string, string> = {};
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  append(...c: unknown[]) {
    this.children.push(...c);
  }
  replaceChildren(...c: unknown[]) {
    this.children = c;
  }
}

// the failure is made after the modules reset, so an OfflineMissingError is the class the page itself imports
async function openPage(makeFailure: () => Promise<Error> | Error) {
  vi.resetModules();
  const failure = await makeFailure();
  const root = new El();
  vi.stubGlobal('document', {
    querySelector: (q: string) => (q === '#player' ? root : null),
    documentElement: new El(),
    body: new El(),
    createElement: (tag: string) => Object.assign(new El(), { tag }),
    title: '',
  });
  vi.stubGlobal('location', { search: '?game=other', href: 'https://x.test/play.html?game=other', replace: vi.fn() });
  vi.stubGlobal('navigator', { onLine: false });
  vi.stubGlobal('addEventListener', vi.fn());
  vi.stubGlobal('window', { addEventListener: vi.fn() });
  const rejected = vi.fn(async () => {
    throw failure;
  });
  vi.doMock('./project/files', () => ({ GameFiles: class {}, loadCatalogList: rejected, withDetails: rejected }));
  vi.doMock('./player/player', () => ({ mountPlayer: vi.fn() }));
  vi.doMock('@lewismoten/gamemaker-sandbox-engine/audio/context', () => ({ unlock: vi.fn() }));
  vi.doMock('./devReload', () => ({ watchForUpdates: vi.fn() }));
  vi.doMock('./errorNotice/watch', () => ({ watchErrors: vi.fn() }));
  vi.doMock('./offline', () => ({ registerServiceWorker: vi.fn() }));
  vi.doMock('./achievements', () => ({ playAchievements: vi.fn() }));
  vi.doMock('./achievements/playSaves', () => ({ playSaves: vi.fn() }));
  vi.doMock('./dosPlayer/catalogPatches', () => ({ catalogPatches: vi.fn() }));
  vi.doMock('./dosPlayer/playerRecord', () => ({ companionPatches: vi.fn() }));
  vi.doMock('./dosPlayer/playerOrigin', () => ({ companionOrigin: vi.fn(), playerAbout: vi.fn() }));
  vi.doMock('./project/storage', () => ({ loadProject: vi.fn(), loadSaveData: vi.fn() }));
  vi.doMock('./project/projectUse', () => ({ markUsed: vi.fn() }));
  vi.doMock('./project/streamGame', () => ({ streamHostedGame: vi.fn() }));
  await import('./play');
  await vi.waitFor(() => expect(root.children.length).toBeGreaterThan(0));
  return root;
}

it('says so, in an alert, when offline and the catalog was never cached (fetch fails)', async () => {
  const root = await openPage(() => new TypeError('Failed to fetch'));
  const alert = root.children[0] as El;
  expect(alert.attrs.role).toBe('alert');
  const h1 = alert.children[0] as El & { tag: string };
  expect(h1.tag).toBe('h1');
  expect(h1.textContent).toContain('isn’t in your offline copy');
});

it('says so for the offline-missing error the ZIP check throws', async () => {
  const root = await openPage(async () => new (await import('./offline/availability')).OfflineMissingError());
  expect(((root.children[0] as El).children[0] as El).textContent).toContain('Not in your offline copy');
});
