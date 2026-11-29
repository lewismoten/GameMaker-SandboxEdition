// Opening disks in today's editor uses the same copy choice as the home page.
import { beforeEach, expect, it, vi } from 'vitest';
import { GameFiles } from '../project/files';
import { saveProject } from '../project/storage';
import type { Disk } from '../retro/dos/disks';
import { chooseCopy } from '../editor/shell/homeCopies';
import { rememberOrigin } from '../editor/shell/homeOrigin';
import { modernDiskProject } from './desk';

vi.mock('./props', () => ({ deskProps: vi.fn() }));
vi.mock('../project/storage', () => ({ saveProject: vi.fn(), newId: () => 'fresh' }));
vi.mock('../editor/shell/homeCopies', () => ({ chooseCopy: vi.fn() }));
vi.mock('../editor/shell/homeOrigin', () => ({ rememberOrigin: vi.fn() }));
const disk: Disk = {
  id: 'cd:nebula',
  title: 'Nebula',
  kind: 'rsd',
  label: 'Nebula',
  gam: 'nebula.gam',
  density: 'HD',
  bytes: 1,
  writeProtected: true,
  color: '',
  stripe: '',
  catalog: { id: 'nebula', title: 'Nebula', kind: 'gameware', path: '', gam: 'nebula.gam' },
  load: vi.fn(async () => new GameFiles([['nebula.gam', Uint8Array.of(1)]])),
};
beforeEach(() => vi.clearAllMocks());

it('opens a personal disk directly', async () => {
  expect(await modernDiskProject({ ...disk, projectId: 'personal' })).toBe('personal');
  expect(chooseCopy).not.toHaveBeenCalled();
  expect(disk.load).not.toHaveBeenCalled();
});

it.each([undefined, { id: 'held', name: 'My Nebula', gam: 'nebula.gam', updated: 1 }])('honors the copy choice %j without loading the disk', async (pick) => {
  vi.mocked(chooseCopy).mockResolvedValue(pick);
  expect(await modernDiskProject(disk)).toBe(pick?.id);
  expect(chooseCopy).toHaveBeenCalledWith('Nebula', 'nebula', 'nebula.gam');
  expect(disk.load).not.toHaveBeenCalled();
  expect(saveProject).not.toHaveBeenCalled();
});

it('saves the fresh copy and remembers its catalog origin when requested', async () => {
  vi.mocked(chooseCopy).mockResolvedValue('new');
  expect(await modernDiskProject(disk)).toBe('fresh');
  expect(saveProject).toHaveBeenCalledWith('fresh', 'Nebula (my copy)', disk.gam, expect.any(GameFiles), undefined);
  expect(rememberOrigin).toHaveBeenCalledWith('fresh', 'nebula');
});
