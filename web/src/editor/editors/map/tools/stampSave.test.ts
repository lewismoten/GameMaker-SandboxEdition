// Saving a stamp under a name already in the block set revises that stamp instead of adding a second one.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../../../core/project';
import type { OverlayState } from './overlay';
import type { Stamp } from './stamps';

const ui = vi.hoisted(() => ({ name: 'House', replace: true }));
vi.mock('../../../core/ui', async (real) => ({
  ...(await real<typeof import('../../../core/ui')>()),
  promptText: vi.fn(() => Promise.resolve(ui.name)),
  confirmDialog: vi.fn(() => Promise.resolve(ui.replace)),
  toast: vi.fn(),
}));
const { confirmDialog } = await import('../../../core/ui');
const { MapTools } = await import('./toolController');

function editor() {
  const extras = new Map<string, unknown>();
  const project = {
    extras: (file: string, key: string, fallback: unknown) => extras.get(`${file}:${key}`) ?? fallback,
    setExtras: (file: string, key: string, value: unknown) => extras.set(`${file}:${key}`, value),
  } as unknown as Project;
  const overlay: OverlayState = { grid: false, found: [], selection: { x: 0, y: 0, w: 3, h: 1 } };
  const host = {
    project,
    blocksArr: new Uint8Array(10000),
    bbl: () => 'HOUSE.BBL',
    blocks: () => [],
    palette: () => new Uint8Array(768),
    imgs: () => [],
    brush: () => 7,
    remember: vi.fn(),
    changed: vi.fn(),
    overlay,
    drawOverlay: vi.fn(),
    setMode: vi.fn(),
  };
  const tools = new MapTools(host, {} as HTMLElement);
  const stamps = () => project.extras('HOUSE.BBL', 'stamps', []) as Stamp[];
  return { tools, host, stamps };
}

describe('saving a stamp', () => {
  beforeEach(() => {
    ui.name = 'House';
    ui.replace = true;
    vi.mocked(confirmDialog).mockClear();
  });

  it('saves a new name without asking', async () => {
    const { tools, host, stamps } = editor();
    host.blocksArr.set([3, 4, 3]);
    await tools.saveStamp();
    expect(confirmDialog).not.toHaveBeenCalled();
    expect(stamps().map((s) => [s.name, s.cells])).toEqual([['House', [3, 4, 3]]]);
  });

  it('replaces the stamp of the same name, keeping its place in the list', async () => {
    const { tools, host, stamps } = editor();
    host.blocksArr.set([3, 4, 3]);
    await tools.saveStamp();
    ui.name = 'Tree';
    await tools.saveStamp();
    const id = stamps()[0].id;
    host.blocksArr.set([3, 3, 4]);
    ui.name = ' house ';
    await tools.saveStamp();
    expect(confirmDialog).toHaveBeenCalledOnce();
    expect(stamps().map((s) => [s.id === id, s.name.trim(), s.cells])).toEqual([
      [true, 'house', [3, 3, 4]],
      [false, 'Tree', [3, 4, 3]],
    ]);
  });

  it('leaves the old stamp alone when the replacement is canceled', async () => {
    const { tools, host, stamps } = editor();
    host.blocksArr.set([3, 4, 3]);
    await tools.saveStamp();
    host.blocksArr.set([3, 3, 4]);
    ui.replace = false;
    await tools.saveStamp();
    expect(stamps().map((s) => s.cells)).toEqual([[3, 4, 3]]);
  });

  it('warns before replacing the first of duplicate names and preserves the others', async () => {
    const { tools, host, stamps } = editor();
    const original = [
      { id: 'tree', name: 'Tree', w: 1, h: 1, cells: [8] },
      { id: 'first', name: 'House', w: 1, h: 1, cells: [1] },
      { id: 'second', name: 'House', w: 2, h: 1, cells: [2, 3] },
    ];
    host.project.setExtras('HOUSE.BBL', 'stamps', original);
    host.blocksArr.set([3, 4, 3]);
    ui.replace = false;
    await tools.saveStamp();
    expect(stamps()).toEqual(original);
    expect(confirmDialog).toHaveBeenCalledWith('Replace stamp', expect.stringContaining('stamp 2 in the list, 1 × 1 blocks'), 'Replace');
    expect(vi.mocked(confirmDialog).mock.calls[0][1]).toContain('other matches');
    ui.replace = true;
    await tools.saveStamp();
    expect(stamps()).toEqual([original[0], { id: 'first', name: 'House', w: 3, h: 1, cells: [3, 4, 3] }, original[2]]);
  });
});
