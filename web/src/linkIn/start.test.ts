// Linked downloads use mocked dialogs and fetchers: no DOM or network is needed.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameFiles } from '../project/files';
import { listProjects, loadProject, saveProject } from '../project/storage';
import { alreadyHave } from '../imported/alreadyHave';
import { fingerprintOf } from '../imported/fingerprint';
import { noteOf, setNote } from '../imported/gameNotes';
import { rememberRemoved, removedGames } from '../imported/removedGames';
import { noteImport } from '../imported/noteMoves';
import { crc32, createZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { runLinkIn } from './start';
import { askToFetch, askToOpen, showLinkError, waitingDialog } from './dialogs';
import { fetchGame } from './fetchGame';
import { unpackGame, type UnpackedGame } from './unpack';

vi.mock('./dialogs', () => ({
  askToFetch: vi.fn(),
  askToOpen: vi.fn(async () => 'cancel'),
  waitingDialog: vi.fn(() => ({ say: vi.fn(), close: vi.fn() })),
  showLinkError: vi.fn(),
}));
vi.mock('./fetchGame', () => ({ fetchGame: vi.fn(async () => []), urlFileName: () => 'game.zip' }));
vi.mock('./unpack', () => ({ unpackGame: vi.fn(async () => ({ files: new GameFiles([['game.gam', new Uint8Array([1])]]), gam: 'game.gam', title: 'Game' })) }));
vi.mock('../project/files', async (original) => ({ ...(await original<typeof import('../project/files')>()), loadCatalog: async () => [] }));
vi.mock('../project/storage', () => ({ listProjects: vi.fn(), loadProject: vi.fn(), saveProject: vi.fn(), newId: () => 'new-id' }));
beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) });
  vi.mocked(listProjects).mockResolvedValue([]);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('does not fetch a linked game when download consent is declined', async () => {
  vi.mocked(askToFetch).mockResolvedValueOnce(false);
  expect(await runLinkIn({ kind: 'open', url: 'https://example.invalid/game.zip', mode: 'play' }, 'web')).toBeUndefined();
  expect(fetchGame).not.toHaveBeenCalled();
  expect(waitingDialog).not.toHaveBeenCalled();
});

it('waits for download consent before fetching and then asks about the inspected game', async () => {
  let accept!: (value: boolean) => void;
  vi.mocked(askToFetch).mockReturnValueOnce(
    new Promise((resolve) => {
      accept = resolve;
    }),
  );
  const pending = runLinkIn({ kind: 'open', url: 'https://example.invalid/game.zip', mode: 'play' }, 'web');
  expect(fetchGame).not.toHaveBeenCalled();
  accept(true);
  await pending;
  expect(fetchGame).toHaveBeenCalledOnce();
  expect(askToOpen).toHaveBeenCalledOnce();
});

const edit = { kind: 'open', url: 'https://example.invalid/game.zip', mode: 'edit' } as const;
const held = { id: 'mine', name: 'My edited game', gam: 'game.gam', updated: 1 };
const zipPrint = fingerprintOf({ gamCrcs: [crc32(Uint8Array.of(1))], playerCrcs: [123] });

it.each(['existing', 'open', 'cancel'] as const)('honors the edit choice %s for a same-site copy kept before fingerprints', async (choice) => {
  localStorage.setItem('gm-received', JSON.stringify({ mine: { origin: new URL(edit.url).origin, mode: 'edit', at: 1 } }));
  vi.mocked(listProjects).mockResolvedValue([held]);
  const files = { 'game.gam': Uint8Array.of(1) };
  vi.mocked(loadProject).mockResolvedValue({ record: { ...held, files }, files: new GameFiles(Object.entries(files)), damage: [] });
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  vi.mocked(askToOpen).mockResolvedValueOnce(choice);
  const dest = await runLinkIn(edit, 'web');
  expect(askToOpen).toHaveBeenCalledWith(expect.objectContaining({ existingName: held.name }));
  expect(dest?.project).toBe(choice === 'existing' ? held.id : choice === 'open' ? 'new-id' : undefined);
  expect(saveProject).toHaveBeenCalledTimes(choice === 'open' ? 1 : 0);
  expect(alreadyHave(zipPrint)).toBe(dest?.project);
});

it('keeps an edited legacy project without attributing the incoming bytes to it', async () => {
  localStorage.setItem('gm-received', JSON.stringify({ mine: { origin: new URL(edit.url).origin, mode: 'edit', at: 1 } }));
  const files = { 'game.gam': Uint8Array.of(99) };
  vi.mocked(listProjects).mockResolvedValue([held]);
  vi.mocked(loadProject).mockResolvedValue({ record: { ...held, files }, files: new GameFiles(Object.entries(files)), damage: [] });
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  vi.mocked(askToOpen).mockResolvedValueOnce('existing');
  expect((await runLinkIn(edit, 'web'))?.project).toBe(held.id);
  expect(alreadyHave(zipPrint)).toBeUndefined();
  expect(saveProject).not.toHaveBeenCalled();
});

it('offers the new link-in copy on a second edit even after its .gam is renamed', async () => {
  vi.mocked(askToFetch).mockResolvedValue(true);
  vi.mocked(askToOpen).mockResolvedValueOnce('open').mockResolvedValueOnce('existing');
  const first = await runLinkIn(edit, 'web');
  vi.mocked(listProjects).mockResolvedValue([{ ...held, id: first!.project!, gam: 'renamed.gam' }]);
  expect(await runLinkIn(edit, 'web')).toEqual(first);
  expect(askToOpen).toHaveBeenLastCalledWith(expect.objectContaining({ existingName: held.name }));
  expect(saveProject).toHaveBeenCalledOnce();
});

it.each(['edit', 'play'] as const)('records the fingerprint of a new %s copy so a later ZIP import recognizes it', async (mode) => {
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  vi.mocked(askToOpen).mockResolvedValueOnce('open');
  const dest = await runLinkIn({ ...edit, mode }, 'web');
  expect(dest?.project).toBe('new-id');
  expect(alreadyHave(zipPrint)).toBe('new-id');
});

it('offers an earlier ZIP import even after its project has been renamed', async () => {
  noteImport(held.id, 'disk.zip', zipPrint);
  vi.mocked(listProjects).mockResolvedValue([held]);
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  vi.mocked(askToOpen).mockResolvedValueOnce('existing');
  expect((await runLinkIn(edit, 'web'))?.project).toBe(held.id);
  expect(askToOpen).toHaveBeenCalledWith(expect.objectContaining({ existingName: held.name }));
  expect(saveProject).not.toHaveBeenCalled();
});

it('ignores deleted projects and link-in copies received from another origin', async () => {
  noteImport('deleted', 'archive.zip', zipPrint);
  noteImport(held.id, 'https://other.invalid', zipPrint);
  localStorage.setItem('gm-received', JSON.stringify({ mine: { origin: 'https://other.invalid', mode: 'play', at: 1 } }));
  vi.mocked(listProjects).mockResolvedValue([held]);
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  await runLinkIn(edit, 'web');
  expect(askToOpen).toHaveBeenCalledWith(expect.objectContaining({ existingName: undefined }));
  expect(saveProject).not.toHaveBeenCalled();
});

it.each([undefined, 'original.zip'])('backfills a live legacy copy with source %s and keeps both route notes', async (source) => {
  const origin = new URL(edit.url).origin;
  localStorage.setItem('gm-received', JSON.stringify({ mine: { origin, mode: 'edit', at: 1 } }));
  const files = { 'game.gam': Uint8Array.of(1) };
  vi.mocked(listProjects).mockResolvedValue([held]);
  vi.mocked(loadProject).mockResolvedValue({ record: { ...held, files }, files: new GameFiles(Object.entries(files)), damage: [] });
  setNote(held.id, { rating: 5, note: 'Keep my route', source });
  const live = noteOf(held.id);
  rememberRemoved({ id: 'deleted', name: 'Another copy', fingerprint: zipPrint, rating: 1, note: 'Discarded route' });
  const removed = removedGames();
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  vi.mocked(askToOpen).mockResolvedValueOnce('existing');
  expect((await runLinkIn(edit, 'web'))?.project).toBe(held.id);
  expect(noteOf(held.id)).toEqual({ ...live, source: source ?? origin, fingerprint: { gam: zipPrint.gam } });
  expect(removedGames()).toEqual(removed);
  expect(saveProject).not.toHaveBeenCalled();
});

it('honors a queued Cancel while checking a ZIP containing only folders', async () => {
  const folders = Array.from({ length: 1024 }, (_, i) => ({ name: `project/maps/${i}/`, data: new Uint8Array() }));
  const zip = await createZip(folders);
  const directoryReads = vi.spyOn(zip, 'subarray');
  const real = await vi.importActual<typeof import('./unpack')>('./unpack');
  vi.mocked(unpackGame).mockImplementationOnce(real.unpackGame);
  vi.mocked(fetchGame).mockResolvedValueOnce([['folders.zip', zip]]);
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  const close = vi.fn();
  vi.mocked(waitingDialog).mockImplementationOnce((_text, onCancel) => ({
    close,
    say(text) {
      if (text === 'Checking the game…') setTimeout(onCancel, 0);
    },
  }));
  vi.useFakeTimers();
  try {
    const pending = runLinkIn(edit, 'web');
    await vi.runAllTimersAsync();
    expect(await pending).toBeUndefined();
    expect(directoryReads.mock.calls.length).toBeGreaterThan(0);
    expect(directoryReads.mock.calls.length).toBeLessThan(folders.length);
    expect(close).toHaveBeenCalledOnce();
    expect(showLinkError).not.toHaveBeenCalled();
    expect(askToOpen).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

// These deferred results also cover readers that cannot stop before their final result.
it.each(['success', 'damaged'] as const)('silently cancels checking before a late %s result', async (result) => {
  const real = await vi.importActual<typeof import('./unpack')>('./unpack');
  let cancel!: () => void;
  const close = vi.fn();
  vi.mocked(waitingDialog).mockImplementationOnce((_text, onCancel) => {
    cancel = onCancel;
    return { say: vi.fn(), close };
  });
  let finish!: () => void;
  let started!: () => void;
  const checking = new Promise<void>((resolve) => {
    started = resolve;
  });
  vi.mocked(unpackGame).mockImplementationOnce(
    (_files, opts) =>
      new Promise<UnpackedGame>((resolve, reject) => {
        expect(opts?.signal).toBeInstanceOf(AbortSignal);
        finish = () => {
          expect(opts?.signal?.aborted).toBe(true);
          if (result === 'damaged') {
            // A real truncated gzip reader reports its error after the visitor has canceled.
            void real.unpackGame([['damaged.gmpak', Uint8Array.of(0x1f, 0x8b, 8, 0, 1, 2, 3)]]).then(resolve, reject);
          } else resolve({ files: new GameFiles([['game.gam', Uint8Array.of(1)]]), gam: 'game.gam', title: 'Game' });
        };
        started();
      }),
  );
  vi.mocked(askToFetch).mockResolvedValueOnce(true);
  const pending = runLinkIn(edit, 'web');
  await checking;
  cancel();
  finish();
  expect(await pending).toBeUndefined();
  expect(close).toHaveBeenCalled();
  expect(askToOpen).not.toHaveBeenCalled();
  expect(showLinkError).not.toHaveBeenCalled();
  expect(saveProject).not.toHaveBeenCalled();
});
