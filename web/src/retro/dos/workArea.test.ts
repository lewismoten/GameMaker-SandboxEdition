// Designer reads and the first write through the DOS folder resolver.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rememberOrigin } from '../../editor/shell/homeOrigin';
import { GameFiles, loadHostedGame, type CatalogEntry } from '../../project/files';
import { listProjects, loadProject, saveProject } from '../../project/storage';
import type { Computer } from '../computer';
import { ComputerFolders } from '../computer/folders';
import { errorBox } from '../text/textUi';
import { hardDiskGames } from './hardDisk';
import { WorkArea } from './workArea';

vi.mock('../../project/storage', () => ({ listProjects: vi.fn(), loadProject: vi.fn(), saveProject: vi.fn(), newId: () => 'fresh' }));
vi.mock('../../project/files', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../project/files')>()), loadHostedGame: vi.fn() }));
vi.mock('../text/textUi', () => ({ errorBox: vi.fn() }));
vi.mock('../../achievements', () => ({ unlockAchievement: vi.fn(), editedFile: vi.fn() }));
vi.mock('../../dosPlayer/catalogPatches', () => ({ catalogCompanionOf: async () => undefined, catalogCompanionById: async () => undefined }));

const catalog: CatalogEntry = { id: 'nebula', title: 'Nebula', kind: 'gameware', path: '', gam: 'nebula.gam' };
const original = new GameFiles([
  ['nebula.gam', Uint8Array.of(1)],
  ['default.pal', Uint8Array.of(7)],
]);
const cd = { drive: 'D', parts: ['GM', 'NEBULA'] };
const installed = { ...cd, drive: 'C' };
const download = { drive: 'C', parts: ['DOWNLOAD', 'NEBULA'] };

function open(at = cd) {
  const pc = Object.assign(Object.create(ComputerFolders.prototype) as Computer, {
    opts: {},
    cdIn: true,
    workDir: () => at,
    catalog: async () => [{ ...catalog, series: 'bizarre', original: {} }],
    downloads: { has: () => true },
    catalogFiles: async () => new Map(original.entries()),
    hdGames: () => hardDiskGames([catalog], ['NEBULA']),
  });
  return new WorkArea(pc);
}

function addHome(verified = true) {
  const copy = { id: 'home', gam: 'nebula.gam', name: 'Edited Nebula', updated: 1 };
  const files = original.copy();
  files.set('default.pal', Uint8Array.of(42));
  vi.mocked(listProjects).mockResolvedValue([copy]);
  vi.mocked(loadProject).mockImplementation(async (id) => (id === copy.id ? { record: { ...copy, files: {} }, files: files.copy(), damage: [] } : undefined));
  if (verified) rememberOrigin(copy.id, catalog.id);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listProjects).mockResolvedValue([]);
  vi.mocked(loadHostedGame).mockImplementation(async () => original.copy());
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());

it.each([cd, installed])('reads and loads the palette on $drive without copying it', async (at) => {
  const work = open(at);
  vi.spyOn(work, 'browse').mockResolvedValue({ ...at, name: 'DEFAULT.PAL', exists: true });
  expect(await work.read('default.pal')).toEqual(Uint8Array.of(7));
  expect(await work.load('Load', 'pal')).toEqual(Uint8Array.of(7));
  expect(errorBox).not.toHaveBeenCalled();
  expect(saveProject).not.toHaveBeenCalled();
});

it('keeps the original readable after declining the first write', async () => {
  const work = open();
  await work.read('default.pal');
  vi.mocked(errorBox).mockResolvedValue('E');
  expect(await work.write('new.pal', Uint8Array.of(9))).toBe(false);
  expect(errorBox).toHaveBeenCalledWith(expect.anything(), expect.any(String), expect.stringContaining('(C)opy it'));
  expect(await work.read('default.pal')).toEqual(Uint8Array.of(7));
  expect(errorBox).toHaveBeenCalledOnce();
  expect(saveProject).not.toHaveBeenCalled();
});

it('reads the original when a project matches only by filename', async () => {
  addHome(false);
  expect(await open().read('default.pal')).toEqual(Uint8Array.of(7));
  expect(errorBox).not.toHaveBeenCalled();
  expect(saveProject).not.toHaveBeenCalled();
});

it.each([cd, download])('writes into the verified copy of an unopened $drive folder', async (at) => {
  const work = open(installed);
  await work.read('default.pal');
  addHome();
  work.useFolder(at); // Integrator Save game as
  vi.mocked(errorBox).mockResolvedValue('O');
  expect(await work.write('new.pal', Uint8Array.of(9))).toBe(true);
  expect(errorBox).toHaveBeenCalledWith(expect.anything(), expect.any(String), expect.stringContaining('(O)pen your copy'));
  expect(saveProject).toHaveBeenCalledOnce();
  const [id, , , files] = vi.mocked(saveProject).mock.calls[0];
  expect(id).toBe('home');
  expect(files.get('default.pal')).toEqual(Uint8Array.of(42));
  expect(files.get('new.pal')).toEqual(Uint8Array.of(9));
});

it('offers the verified copy when the save picker targets another folder of the same catalog game', async () => {
  const work = open(download);
  await work.read('default.pal');
  addHome();
  vi.spyOn(work, 'browse').mockResolvedValue({ ...cd, name: 'NEW.PAL', exists: false });
  vi.mocked(errorBox).mockResolvedValue('O');
  expect(await work.save('Save as', 'pal', Uint8Array.of(9))).toBe(true);
  expect(vi.mocked(saveProject).mock.calls.map(([id]) => id)).toEqual(['home']);
});

it('keeps a loaded CD palette separate if a verified copy appears before saving', async () => {
  const work = open(cd);
  vi.spyOn(work, 'browse').mockResolvedValue({ ...cd, name: 'DEFAULT.PAL', exists: true });
  const palette = await work.load('Load palette', 'pal');
  expect(palette).toEqual(Uint8Array.of(7));
  addHome();
  expect(await work.read('default.pal')).toEqual(palette);
  vi.mocked(errorBox).mockResolvedValue('C');
  palette![0] = 9;
  expect(await work.save('Save palette', 'pal', palette!)).toBe(true);
  expect(errorBox).toHaveBeenCalledOnce();
  expect(errorBox).toHaveBeenCalledWith(expect.anything(), expect.any(String), expect.stringContaining('(C)reate a new copy'));
  const ids = vi.mocked(saveProject).mock.calls.map(([id]) => id);
  expect(new Set(ids)).toEqual(new Set(['fresh']));
  expect(await work.read('default.pal')).toEqual(Uint8Array.of(9));
});
