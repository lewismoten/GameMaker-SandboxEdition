// HEXEDIT's "Byte by byte" badge ("Looked inside a file") counts only once a file is open in the viewer.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RetroHost } from '../host';
import { unlockAchievement } from '../../achievements';
import { openFile } from './hexFiles';
import { pickList } from '../hacks/dosUi';
import { runHexEdit } from './hexEdit';

vi.mock('../../achievements', () => ({ unlockAchievement: vi.fn() }));
vi.mock('./hexFiles', async (load) => ({ ...(await load<typeof import('./hexFiles')>()), openFile: vi.fn(), listFolder: vi.fn(async () => []) }));
vi.mock('../hacks/dosUi', async (load) => ({ ...(await load<typeof import('../hacks/dosUi')>()), pickList: vi.fn(async () => ({ key: 'Escape', i: 0 })) }));

/** A desk PC whose screen takes any call and whose keyboard presses Esc. */
function host(): RetroHost {
  const screen = new Proxy({}, { get: () => () => undefined });
  return {
    screen,
    keys: { next: async () => ({ key: 'Escape' }) },
    workDir: () => ({ drive: 'C', parts: [] }),
    fs: { find: async () => ({ dir: false }) },
  } as unknown as RetroHost;
}

beforeEach(() => vi.clearAllMocks());

describe('HEXEDIT badge', () => {
  it('does not count help, a missing file or Esc at the file list', async () => {
    await runHexEdit(host(), ['/?']);
    vi.mocked(openFile).mockResolvedValueOnce(undefined);
    await runHexEdit(host(), ['NOSUCH.GAM']);
    await runHexEdit(host(), []);
    expect(pickList).toHaveBeenCalledOnce();
    expect(unlockAchievement).not.toHaveBeenCalled();
  });

  it('counts once a file is open', async () => {
    vi.mocked(openFile).mockResolvedValueOnce({ path: 'C:\\AUTOEXEC.BAT', name: 'AUTOEXEC.BAT', bytes: new TextEncoder().encode('@ECHO OFF\r\n') });
    await runHexEdit(host(), ['AUTOEXEC.BAT']);
    expect(vi.mocked(unlockAchievement).mock.calls).toEqual([['desk-hexedit']]);
  });
});
