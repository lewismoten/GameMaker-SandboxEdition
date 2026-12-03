// Read-only games keep preview choices local to the download dialog; someone else's shareware has no download.
import { expect, it, vi } from 'vitest';
import { chooseDownload } from './download';
import { isPlayOnlyProject } from './released';
import { Workspace } from './workspace';

vi.mock('./released', () => ({ readOnlyBar: vi.fn(), isPlayOnlyProject: vi.fn(() => false) }));
vi.mock('./download', () => ({ chooseDownload: vi.fn() }));

it.each([true, false])('only offers preference persistence for editable projects (readOnly=%s)', async (readOnly) => {
  const setExportPreviews = vi.fn();
  const workspace = Object.assign(Object.create(Workspace.prototype) as Workspace, {
    project: { readOnly, game: () => ({ scenes: [] }), setExportPreviews },
  });
  await workspace['chooseDownload']();
  const [game] = vi.mocked(chooseDownload).mock.lastCall!;
  game.setPreviews?.(false);
  expect(setExportPreviews.mock.calls).toEqual(readOnly ? [] : [[false]]);
});

it('offers no download for shareware opened to look inside', async () => {
  vi.mocked(chooseDownload).mockClear();
  vi.mocked(isPlayOnlyProject).mockReturnValueOnce(true);
  const workspace = Object.assign(Object.create(Workspace.prototype) as Workspace, {
    project: { readOnly: true, game: () => ({ scenes: [] }) },
  });
  await workspace['chooseDownload']();
  expect(chooseDownload).not.toHaveBeenCalled();
});
