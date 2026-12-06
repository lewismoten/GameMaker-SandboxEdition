// Exercise the real shelf's deferred draws and opens across disposal, including black-light URLs.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CatalogEntry } from '../../project/files';
import type { BoxFaces } from './gameBox';
import { gameShelf } from './shelf';

vi.mock('../../editor/core/ui', () => ({ h: (_tag: string, attrs: Record<string, unknown>) => new ShelfElement(attrs) }));
vi.mock('./gameBox', () => ({
  drawBox: vi.fn(),
  releaseFaces: vi.fn((faces: BoxFaces) => {
    for (const url of Object.values(faces)) release(url);
  }),
}));
vi.mock('./boxUv', () => ({
  uvGame: vi.fn(),
  dressUv: vi.fn((_model: unknown, faces: BoxFaces) => {
    if (!glowing.has(faces)) glowing.set(faces, allocate());
  }),
  releaseUv: vi.fn((faces: BoxFaces) => {
    const url = glowing.get(faces);
    if (url) release(url);
    glowing.delete(faces);
  }),
}));
vi.mock('./boxViewer', () => ({ boxModel: vi.fn(() => ({})), openBoxViewer: vi.fn() }));
const contents = vi.hoisted(() => ({ build: vi.fn((..._args: unknown[]) => ({})), started: vi.fn(), finish: () => {} }));
vi.mock('./gameBoxContents', async () => {
  contents.started();
  await new Promise<void>((resolve) => (contents.finish = resolve));
  return { sandboxBoxContents: contents.build };
});
vi.mock('../room/wallPoster', () => ({ setPosterWall: vi.fn(), hideWallPoster: vi.fn(), showWallPoster: vi.fn() }));
vi.mock('./boxAddress', () => ({
  boxIdFromOpen: (id: string) => id,
  restorableBox: (id: string) => id,
  turnInAddress: () => undefined,
  boxInAddress: () => undefined,
  dropBoxFromAddress: vi.fn(),
}));

class ShelfElement {
  children: ShelfElement[] = [];
  style = { setProperty: vi.fn() };
  classList = { contains: (name: string) => name === 'bl-uv', toggle: vi.fn() };
  replaceChildren = vi.fn();
  isConnected = true;
  constructor(public attrs: Record<string, unknown> = {}) {}
  append(...children: ShelfElement[]) {
    this.children.push(...children);
  }
  closest() {
    return this;
  }
  querySelector(selector: string) {
    return selector === '.box3d' ? {} : null;
  }
  focus() {}
}

const active = new Set<string>();
const glowing = new Map<BoxFaces, string>();
function allocate() {
  const url = URL.createObjectURL(new Blob(['box']));
  active.add(url);
  return url;
}
function release(url: string) {
  URL.revokeObjectURL(url);
  active.delete(url);
}
function faces(): BoxFaces {
  return { front: allocate(), left: 'left', back: 'back', right: 'right', top: 'top', bottom: 'bottom' };
}
function deferred() {
  let resolve!: (faces: BoxFaces) => void;
  const promise = new Promise<BoxFaces>((done) => (resolve = done));
  return { promise, resolve };
}
const settle = () => new Promise<void>((done) => setImmediate(done));
const games = [
  { id: 'one', title: 'One' },
  { id: 'two', title: 'Two' },
] as CatalogEntry[];
const { drawBox, releaseFaces } = await import('./gameBox');
const { dressUv, uvGame } = await import('./boxUv');
const { openBoxViewer, boxModel } = await import('./boxViewer');
let frames: FrameRequestCallback[];
const paint = () => {
  const pending = frames;
  frames = [];
  pending.forEach((f) => f(0));
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(drawBox).mockReset();
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal(
    'MutationObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  for (const url of active) release(url);
  glowing.clear();
  vi.unstubAllGlobals();
});

it('starts the contents import after a paint and skips construction if closed while loading', async () => {
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockResolvedValueOnce(faces());
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games, { insert: vi.fn(), restore: 'one' }))!;
  await settle();
  const slot = vi.mocked(openBoxViewer).mock.calls[0][2].extras! as unknown as ShelfElement;
  expect(contents.started).not.toHaveBeenCalled();
  paint(); // callbacks before the viewer's first paint must not start Vite's preloads
  await settle();
  expect(contents.started).not.toHaveBeenCalled();
  paint();
  await settle();
  expect(contents.started).toHaveBeenCalledOnce();
  slot.isConnected = false;
  contents.finish();
  await settle();
  expect(contents.build).not.toHaveBeenCalled();
  expect(slot.children).toHaveLength(0);
  shelf.dispose();
});

it.each(['click', 'restore'] as const)('fills a %s viewer after painting', async (kind) => {
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockResolvedValueOnce(faces());
  const insert = vi.fn();
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games, { insert, restore: kind === 'restore' ? 'one' : undefined }))!;
  if (kind === 'click') {
    const button = (shelf.element as unknown as ShelfElement).children[0].children[0];
    (button.attrs.onclick as () => void)();
  }
  await settle();
  const slot = vi.mocked(openBoxViewer).mock.calls[0][2].extras! as unknown as ShelfElement;
  paint();
  expect(slot.children).toHaveLength(0);
  paint();
  await settle();
  expect(contents.build).toHaveBeenCalledOnce();
  expect(contents.build.mock.calls[0][0]).toBe(games[0]);
  expect(slot.children).toHaveLength(1);
  shelf.dispose();
});

it('skips detached pages before loading and fills only the current box on reopen or step', async () => {
  vi.mocked(drawBox).mockImplementation(async () => faces());
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games, { insert: vi.fn(), restore: 'one' }))!;
  await settle();
  const actions = vi.mocked(openBoxViewer).mock.calls[0][2];
  const old = actions.extras! as unknown as ShelfElement;
  old.isConnected = false;
  const next = (await actions.step!(1))!;
  paint();
  paint();
  await settle();
  expect(old.children).toHaveLength(0);
  expect(contents.build).toHaveBeenCalledOnce();
  expect(contents.build.mock.calls[0][0]).toBe(games[1]);
  expect((next.actions.extras! as unknown as ShelfElement).children).toHaveLength(1);
  shelf.dispose();
});

it.each(['full', 'cover'] as const)('releases a deferred %s draw without installing faces or allocating UV after disposal', async (kind) => {
  const pending = deferred();
  vi.mocked(drawBox)
    .mockResolvedValueOnce(faces())
    .mockReturnValueOnce(kind === 'full' ? pending.promise : new Promise(() => {}));
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games, { insert: vi.fn() }))!;
  if (kind === 'cover') {
    vi.mocked(drawBox)
      .mockReturnValueOnce(pending.promise)
      .mockReturnValueOnce(new Promise(() => {}));
    shelf.face('two');
  }
  expect(active.size).toBeGreaterThan(0); // black light allocated URLs before disposal
  shelf.dispose();
  expect(active.size).toBe(0);
  const allocations = vi.mocked(dressUv).mock.calls.length;
  const registrations = vi.mocked(uvGame).mock.calls.length;
  const installations = vi.mocked(boxModel).mock.calls.length;
  const abandoned = faces();
  pending.resolve(abandoned);
  await settle();
  expect(dressUv).toHaveBeenCalledTimes(allocations);
  expect(uvGame).toHaveBeenCalledTimes(registrations);
  expect(boxModel).toHaveBeenCalledTimes(installations);
  expect(releaseFaces).toHaveBeenCalledWith(abandoned);
  expect(active.size).toBe(0);
});

it.each(['click', 'restore'] as const)('does not show a pending %s viewer after disposal', async (kind) => {
  const pending = deferred();
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockReturnValueOnce(pending.promise);
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games.slice(0, 1), {
    insert: vi.fn(),
    restore: kind === 'restore' ? 'one' : undefined,
  }))!;
  if (kind === 'click') {
    const slot = (shelf.element as unknown as ShelfElement).children[0].children[0];
    (slot.attrs.onclick as () => void)();
  }
  shelf.dispose();
  pending.resolve(faces());
  await settle();
  expect(openBoxViewer).not.toHaveBeenCalled();
  expect(active.size).toBe(0);
});

it('does not return a viewer page when a pending step finishes after disposal', async () => {
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockResolvedValueOnce(faces());
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games, { insert: vi.fn(), restore: 'one' }))!;
  await settle();
  const actions = vi.mocked(openBoxViewer).mock.calls[0][2];
  const pending = deferred();
  vi.mocked(drawBox)
    .mockReturnValueOnce(new Promise(() => {}))
    .mockReturnValueOnce(pending.promise);
  const stepping = actions.step!(1);
  shelf.dispose();
  pending.resolve(faces());
  expect(await stepping).toBeUndefined();
  expect(active.size).toBe(0);
});

it('can activate the same shelf button again after both renders fail before intersection', async () => {
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockResolvedValueOnce(faces());
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games, { insert: vi.fn() }))!;
  const slot = (shelf.element as unknown as ShelfElement).children.flatMap((row) => row.children)[1];
  const activate = slot.attrs.onclick as () => void;
  vi.mocked(drawBox).mockRejectedValueOnce(new Error('cover unavailable')).mockRejectedValueOnce(new Error('box unavailable'));
  activate();
  await settle();
  expect(openBoxViewer).not.toHaveBeenCalled();

  const recovered = faces();
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockResolvedValueOnce(recovered);
  activate();
  await settle();
  expect(vi.mocked(openBoxViewer).mock.calls[0]?.[1]).toBe(recovered);
  shelf.dispose();
});

it('keeps the current viewer page when the next box cannot render', async () => {
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockResolvedValueOnce(faces());
  const shelf = (await gameShelf(new ShelfElement() as unknown as HTMLElement, games, { insert: vi.fn(), restore: 'one' }))!;
  await settle();
  const actions = vi.mocked(openBoxViewer).mock.calls[0][2];
  vi.mocked(drawBox).mockRejectedValueOnce(new Error('cover unavailable')).mockRejectedValueOnce(new Error('box unavailable'));
  await expect(actions.step!(1)).resolves.toBeUndefined();
  const recovered = faces();
  vi.mocked(drawBox).mockResolvedValueOnce(faces()).mockResolvedValueOnce(recovered);
  expect((await actions.step!(1))?.faces).toBe(recovered);
  shelf.dispose();
});
