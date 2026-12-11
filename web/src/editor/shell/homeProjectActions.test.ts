// Library actions for a saved game, including rename confirmation and replacing a paused Undo notice.
import { expect, it, vi } from 'vitest';
import { FakeDoc } from '../../../test/fakeDom';
import { fakeProjectDb, type ProjectRow } from '../../../test/fakeProjectDb';
import { GameFiles } from '../../project/files';
import { listProjects, saveProject } from '../../project/storage';
import * as ui from '../core/ui';
import { projectMenuItems, undoToast } from './homeProjectActions';

it('expires a paused notice on replacement and each notice only once', () => {
  vi.useFakeTimers();
  const doc = new FakeDoc();
  vi.stubGlobal('document', Object.assign(doc, { querySelector: () => doc.body.children.find((el) => el.isConnected) }));
  const first = vi.fn();
  const second = vi.fn();
  try {
    undoToast('First', async () => {}, 100, first);
    const old = doc.body.children[0];
    old.fire('pointerenter');
    vi.advanceTimersByTime(200);
    expect(first).not.toHaveBeenCalled();
    undoToast('Second', async () => {}, 100, second);
    expect(first).toHaveBeenCalledTimes(1);
    expect(old.isConnected).toBe(false);
    old.children[2].fire('click');
    vi.runAllTimers();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('lets the author cancel a name collision or rename just the selected game', async () => {
  const rows = new Map<string, ProjectRow>();
  vi.stubGlobal('indexedDB', fakeProjectDb(rows));
  const doc = new FakeDoc();
  vi.stubGlobal('document', doc);
  const prompt = vi.spyOn(ui, 'promptText').mockResolvedValue('moon');
  const confirm = vi.spyOn(ui, 'confirmDialog').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const refresh = vi.fn(async () => {});
  try {
    await saveProject('original', 'Moon', 'game.gam', new GameFiles());
    await saveProject('copy', 'Moon copy', 'game.gam', new GameFiles());
    const copy = (await listProjects()).find((p) => p.id === 'copy')!;
    document.body.append(...projectMenuItems(copy, refresh).filter((item) => item !== null));
    const rename = doc.body.children.find((item) => item.children[0]?.textContent === 'Rename…')!;
    rename.fire('click');
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce(), { interval: 1 });
    expect(rows.get('copy')?.name).toBe('Moon copy');
    expect(refresh).not.toHaveBeenCalled();
    rename.fire('click');
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce(), { interval: 1 });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(rows.get('copy')?.name).toBe('moon');
    expect(rows.get('original')?.name).toBe('Moon');
  } finally {
    prompt.mockRestore();
    confirm.mockRestore();
    vi.unstubAllGlobals();
  }
});
