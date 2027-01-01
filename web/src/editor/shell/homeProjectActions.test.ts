// Library actions for a saved game, including rename confirmation and replacing a paused Undo notice.
import { expect, it, vi } from 'vitest';
import { FakeDoc } from '../../../test/fakeDom';
import { fakeProjectDb, type ProjectRow } from '../../../test/fakeProjectDb';
import { GameFiles } from '../../project/files';
import { listProjects, saveProject } from '../../project/storage';
import * as ui from '../core/ui';
import { listedUnder, setImported } from './homeOrigin';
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

it('says which home list a duplicate of an imported game is filed under', async () => {
  const rows = new Map<string, ProjectRow>();
  const mem = new Map<string, string>();
  vi.stubGlobal('indexedDB', fakeProjectDb(rows));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  });
  const doc = new FakeDoc();
  vi.stubGlobal('document', doc);
  const toast = vi.spyOn(ui, 'toast').mockImplementation(() => {});
  try {
    await saveProject('brought', 'Moon', 'game.gam', new GameFiles());
    setImported('brought', true);
    const game = (await listProjects()).find((p) => p.id === 'brought')!;
    document.body.append(...projectMenuItems(game, async () => {}).filter((item) => item !== null));
    doc.body.children.find((item) => item.children[0]?.textContent === 'Duplicate')!.fire('click');
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Made “Moon copy” under Imported. “Moon” is unchanged.'), { interval: 1 });
    const copy = (await listProjects()).find((p) => p.name === 'Moon copy')!;
    expect(listedUnder(copy.id)).toBe('Imported');
  } finally {
    toast.mockRestore();
    vi.unstubAllGlobals();
  }
});
