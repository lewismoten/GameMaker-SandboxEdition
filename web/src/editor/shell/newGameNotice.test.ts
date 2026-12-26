// New game's warning: one at a time, kept on the page, and a failed first save says so with the download problems.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeDoc } from '../../../test/fakeDom';
import { modal, notice, toast } from '../core/ui';
import { Project } from '../core/project';
import { newGame } from './homeImport';
import * as achievements from '../../achievements';
import * as assets from '../../project/files';
import * as opening from '../tools/opening/openingFields';

const closers: ReturnType<typeof vi.fn>[] = [];
vi.mock('./homeCards', () => ({ playLink: vi.fn(), showNotice: vi.fn() }));
vi.mock('../core/ui', async (original) => ({
  ...(await original<typeof import('../core/ui')>()),
  toast: vi.fn(),
  notice: vi.fn(() => {
    const close = vi.fn();
    closers.push(close);
    return close;
  }),
  modal: vi.fn().mockResolvedValue(undefined),
}));

function offlineStarter() {
  vi.stubGlobal('document', new FakeDoc());
  vi.spyOn(achievements, 'unlockAchievement').mockImplementation(() => {});
  vi.spyOn(opening, 'openingFields').mockReturnValue({ el: document.createElement('div'), value: () => undefined });
  vi.spyOn(assets, 'loadCatalog').mockRejectedValue(new Error('offline'));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.mocked(notice).mockClear();
  vi.mocked(toast).mockClear();
  closers.length = 0;
});

it('says a failed first save could not be saved, with the missing starter, and stays on the home page', async () => {
  offlineStarter();
  vi.mocked(modal).mockResolvedValueOnce({ name: 'Cloud', start: 'starter', opening: { style: 'none', name: '' } });
  vi.spyOn(Project.prototype, 'saveNow').mockRejectedValueOnce(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
  const openProject = vi.fn();
  await newGame({ openProject });
  expect(openProject).not.toHaveBeenCalled();
  expect(toast).not.toHaveBeenCalled();
  expect(notice).toHaveBeenCalledWith('“Cloud” could not be saved. The quota has been exceeded. The CD starter level was also unavailable.', 'error', {
    persistent: true,
    page: true,
  });
});

it('closes the last kept New game warning before the next attempt', async () => {
  offlineStarter();
  vi.spyOn(Project.prototype, 'saveNow').mockRejectedValue(new Error('Disk full.'));
  vi.mocked(modal).mockResolvedValueOnce({ name: 'One', start: 'starter', opening: { style: 'none', name: '' } });
  await newGame({ openProject: vi.fn() });
  vi.mocked(modal).mockResolvedValueOnce({ name: 'Two', start: 'starter', opening: { style: 'none', name: '' } });
  await newGame({ openProject: vi.fn() });
  expect(closers).toHaveLength(2);
  expect(closers[0]).toHaveBeenCalledOnce();
  expect(closers[1]).not.toHaveBeenCalled();
});
