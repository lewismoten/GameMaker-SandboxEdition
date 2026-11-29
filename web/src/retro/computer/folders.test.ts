// Read-only CD and disk folders resolve to the same personal copies as the home page.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { originId, rememberOrigin } from '../../editor/shell/homeOrigin';
import { GameFiles, type CatalogEntry } from '../../project/files';
import { listProjects, loadProject, saveProject } from '../../project/storage';
import { hardDiskGames } from '../dos/hardDisk';
import { errorBox } from '../text/textUi';
import { ComputerFolders } from './folders';

vi.mock('../../project/storage', () => ({ listProjects: vi.fn(), loadProject: vi.fn(), saveProject: vi.fn(), newId: () => 'fresh' }));
vi.mock('../../dosPlayer/catalogPatches', () => ({ catalogCompanionById: async () => undefined }));
vi.mock('../text/textUi', () => ({ errorBox: vi.fn() }));

const cd: CatalogEntry = { id: 'nebula', title: 'Nebula', kind: 'gameware', path: '', gam: 'nebula.gam' };
const files = new GameFiles([['nebula.gam', Uint8Array.of(42)]]);
const mine = { id: 'home', name: 'My Nebula', gam: 'nebula.gam', updated: 1 };
function folders(installed: string[]) {
  return Object.assign(Object.create(ComputerFolders.prototype) as ComputerFolders, {
    opts: { onDisksChanged: vi.fn() },
    hdGames: () => hardDiskGames([cd], installed),
    gameIn: vi.fn(async () => ({ title: cd.title, kind: 'cd' as const, catalogId: cd.id, where: 'D:\\GM\\NEBULA', files })),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());

it.each([true, false])('reopens the personal folder including a legacy copy (recorded origin %s)', async (hasOrigin) => {
  if (hasOrigin) rememberOrigin(mine.id, cd.id);
  vi.mocked(listProjects).mockResolvedValue([mine]);
  vi.mocked(loadProject).mockResolvedValue({ record: { ...mine, files: {} }, files, damage: [] });
  vi.mocked(errorBox).mockResolvedValue('O');
  const pc = folders(['NEBULA']);
  expect((await pc.editableGameIn('D', ['GM', 'NEBULA']))?.id).toBe(mine.id);
  expect(pc.copiedTo).toBe('C:\\GM\\NEBULA1');
  expect(errorBox).toHaveBeenCalledWith(pc, expect.any(String), expect.stringContaining('(O)pen your copy in C:\\GM\\NEBULA1'));
  expect(saveProject).not.toHaveBeenCalled();
});

it('uses the installed folder when there is no personal copy', async () => {
  vi.mocked(listProjects).mockResolvedValue([]);
  vi.mocked(loadProject).mockResolvedValue({ record: { ...mine, id: 'hd-nebula', files: {} }, files, damage: [] });
  vi.mocked(errorBox).mockResolvedValue('C');
  const pc = folders(['NEBULA']);
  expect((await pc.editableGameIn('D', ['GM', 'NEBULA']))?.id).toBe('hd-nebula');
  expect(pc.copiedTo).toBe('C:\\GM\\NEBULA');
  expect(saveProject).not.toHaveBeenCalled();
});

it('can exit the prompt without opening or creating a project', async () => {
  vi.mocked(listProjects).mockResolvedValue([mine]);
  vi.mocked(errorBox).mockResolvedValue('E');
  const pc = folders([]);
  expect(await pc.editableGameIn('D', ['GM', 'NEBULA'])).toBeUndefined();
  expect(pc.copiedTo).toBeUndefined();
  expect(loadProject).not.toHaveBeenCalled();
  expect(saveProject).not.toHaveBeenCalled();
});

it('creates a copy with its catalog origin when a same-named game belongs to another disk', async () => {
  rememberOrigin(mine.id, 'another-game');
  vi.mocked(listProjects).mockResolvedValue([mine]);
  vi.mocked(errorBox).mockResolvedValue('C');
  expect((await folders([]).editableGameIn('D', ['GM', 'NEBULA']))?.id).toBe('fresh');
  expect(saveProject).toHaveBeenCalledOnce();
  expect(originId('fresh')).toBe(cd.id);
});
