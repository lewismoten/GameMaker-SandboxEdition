// Reloading Home keeps its imported tag filter until the saved games' tags are known.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeDoc, type FakeEl } from '../../../test/fakeDom';
import type { homeLibrary } from './homeLibrary';

vi.mock('./homeLibrary', () => ({ SORT_KEY: 'gm-my-sort' }));

beforeEach(() => {
  vi.resetModules();
  const storage = new Map([
    ['gm-imported-tag-filter', 'maze'],
    ['gm-home-category', 'imported'],
    ['gm-imported-tags-v2', JSON.stringify({ maze: { v: 1, tags: ['maze'], known: false }, platform: { v: 1, tags: ['platformer'], known: false } })],
  ]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) });
  vi.stubGlobal('document', new FakeDoc());
});
afterEach(() => vi.unstubAllGlobals());

it.each([true, false])('validates the saved tag only after loading (matching game: %s) and refreshes the picker', async (matching) => {
  const { homeFilters } = await import('./homeFilters');
  const { tagShown } = await import('./homeTags');
  const projects = (matching ? ['maze', 'platform'] : ['platform']).map((id) => ({ id, updated: 1, gam: 'GAME.GAM' }));
  const lib = { projects, own: () => projects } as unknown as ReturnType<typeof homeLibrary>;
  const select = vi.fn(async () => {});
  const filters = homeFilters(lib, document.createElement('input'), document.createElement('div'), {
    select,
    selectAndFocus: vi.fn(),
    atEnd: vi.fn(),
    announce: vi.fn(),
    pack: vi.fn(),
  });
  const box = filters.tagBox as unknown as FakeEl;
  // Focusing or tapping before the background read finishes must not erase the saved choice.
  box.fire('focusin');
  box.fire('pointerdown');
  filters.readTags();
  await vi.waitFor(() => expect(select).toHaveBeenCalledWith('imported'), { interval: 1 });
  expect(tagShown('platform')).toBe(!matching);
  if (matching) expect(tagShown('maze')).toBe(true);
  const options = box.children.find((el) => el.tag === 'select')!.children;
  expect(options.map((el) => el.attrs.value)).toEqual(matching ? ['', 'maze', 'platformer'] : ['', 'platformer']);
  expect(options.find((el) => el.hasAttribute('selected'))?.attrs.value).toBe(matching ? 'maze' : '');
});
