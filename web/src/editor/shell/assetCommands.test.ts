// Adding files to a category: every reason a file was not added reaches the author in one error
// (separate error toasts replaced each other, leaving only the last), kept until dismissed when
// there are several, and closed when the next batch starts.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ui = vi.hoisted(() => ({
  notices: [] as { message: string; kind: string; persistent: boolean; closed: boolean }[],
  toasts: [] as { message: string; kind: string }[],
}));

vi.mock('../core/ui', () => ({
  h: () => ({}),
  download: () => {},
  modal: () => Promise.resolve(undefined),
  confirmDialog: () => Promise.resolve(false),
  promptText: () => Promise.resolve(undefined),
  toast: (message: string, kind = 'info') => void ui.toasts.push({ message, kind }),
  notice: (message: string, kind = 'info', opts: { persistent?: boolean } = {}) => {
    const n = { message, kind, persistent: !!opts.persistent, closed: false };
    ui.notices.push(n);
    return () => void (n.closed = true);
  },
}));
vi.mock('./assetFiles', () => ({
  assetNames: () => [],
  primaryAsset: () => undefined,
  readAsset: () => undefined,
  sameAssetType: () => true,
  writeAsset: (project: { files: Map<string, Uint8Array> }, name: string, asset: { bytes: Uint8Array }) => {
    if (name.startsWith('bad')) throw new Error('That file is damaged');
    project.files.set(name, asset.bytes);
  },
}));

vi.mock('./released', () => ({ isPlayOnlyProject: () => false }));
vi.mock('./usedBy', () => ({ deleteMessage: () => '', replaceMessage: () => '' }));
vi.mock('./assetClipboard', () => ({ copiedAsset: () => undefined, copyAsset: () => {} }));

const { assetCommands } = await import('./assetCommands');

const project = { readOnly: false, files: new Map<string, Uint8Array>(), freeName: (base: string, ext: string) => `${base}1.${ext}` };
const file = (name: string) => ({ name, arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) }) as File;
const add = (names: string[]) => assetCommands(project as never, () => {}).importFiles('gif', names.map(file));

beforeEach(() => {
  ui.notices.length = 0;
  ui.toasts.length = 0;
  project.files.clear();
});

describe('adding files', () => {
  it('names every file not added in one kept error, and still says what was added', async () => {
    await add(['bad1.gif', 'bad2.gif', 'good.gif', 'tune.cmf']);
    expect(ui.toasts).toEqual([{ message: 'Added 1 file.', kind: 'info' }]);
    expect(ui.notices).toEqual([
      {
        message:
          'Could not add bad1.gif: That file is damaged. Could not add bad2.gif: That file is damaged. Choose files belonging to pictures for this category.',
        kind: 'error',
        persistent: true,
        closed: false,
      },
    ]);
  });

  it('closes the kept error when the next batch starts', async () => {
    const commands = assetCommands(project as never, () => {});
    await commands.importFiles('gif', [file('bad1.gif'), file('bad2.gif')]);
    await commands.importFiles('gif', [file('good.gif')]);
    expect(ui.notices.map((n) => n.closed)).toEqual([true]);
  });

  it('leaves a single reason as an ordinary error toast', async () => {
    await add(['bad1.gif']);
    expect(ui.notices).toEqual([]);
    expect(ui.toasts).toEqual([{ message: 'Could not add bad1.gif: That file is damaged.', kind: 'error' }]);
  });
});
