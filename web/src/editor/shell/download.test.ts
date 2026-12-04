// Download's messages after a build: a failure, and a Pocket file with notes on what it leaves out,
// stay until dismissed (a fading toast can end before the reasons are read); a plain save still fades.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ui = vi.hoisted(() => ({
  picked: { kind: 'pocket', alt: false, previews: false },
  notices: [] as { message: string; kind: string; persistent: boolean; closed: boolean }[],
  toasts: [] as { message: string; kind: string }[],
  pocket: (): unknown => {
    throw new Error('unset');
  },
}));

vi.mock('./download.css', () => ({}));
vi.mock('../core/ui', () => ({
  h: () => ({}),
  download: () => {},
  modal: () => Promise.resolve(ui.picked),
  toast: (message: string, kind = 'info') => void ui.toasts.push({ message, kind }),
  notice: (message: string, kind = 'info', opts: { persistent?: boolean } = {}) => {
    const n = { message, kind, persistent: !!opts.persistent, closed: false };
    ui.notices.push(n);
    return () => void (n.closed = true);
  },
}));
vi.mock('../../achievements', () => ({ downloaded: () => {} }));
vi.mock('../../export/pocketLibrary', () => ({ pocketCategory: () => ({ category: ['imported', 'unsorted'] }) }));
vi.mock('../../export/exportPocket', () => ({ exportPocket: () => ui.pocket() }));

const { chooseDownload } = await import('./download');

const game = { title: 'Test', gam: 'TEST.GAM', id: 'test', files: () => Promise.resolve({} as never) };
const kept = () => ui.notices.filter((n) => n.persistent && !n.message.startsWith('Building'));

beforeEach(() => {
  ui.notices.length = 0;
  ui.toasts.length = 0;
});

describe('download messages', () => {
  it('keeps a refusal with several reasons until dismissed, and closes it when the next build starts', async () => {
    const why = "This game won't play on the Pocket Player. It has more than 30 levels. A level links to scene 4, which isn't a level.";
    ui.pocket = () => {
      throw new Error(why);
    };
    await chooseDownload(game);
    expect(kept()).toEqual([{ message: why, kind: 'error', persistent: true, closed: false }]);
    expect(ui.toasts).toEqual([]);
    ui.pocket = () => ({ name: 'TEST.GMP', bytes: new Uint8Array(1), notes: [] });
    await chooseDownload(game);
    expect(ui.notices.find((n) => n.message === why)?.closed).toBe(true);
    expect(ui.toasts.map((t) => t.message)).toEqual(['Saved TEST.GMP. Copy it into the pocket folder on the microSD card, then restart the board.']);
  });

  it('keeps a saved Pocket file’s notes on what the board leaves out', async () => {
    ui.pocket = () => ({ name: 'TEST.GMP', bytes: new Uint8Array(1), notes: ['Some pictures between levels are left out (A.PCX).'] });
    await chooseDownload(game);
    expect(kept()).toHaveLength(1);
    expect(kept()[0]).toMatchObject({ kind: 'info', closed: false });
    expect(kept()[0].message).toContain('left out (A.PCX)');
    expect(ui.toasts).toEqual([]);
  });
});
