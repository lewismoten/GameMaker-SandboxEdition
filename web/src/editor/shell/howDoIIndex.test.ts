// Deferred file reads must respect navigation and later question selections, and only an opened
// map earns Learn by looking.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeDoc, type FakeEl } from '../../../test/fakeDom';
import { unlockAchievement } from '../../achievements';
import { playHref, seeHref } from './howDoIGo';
import { questionButtons } from './howDoIIndex';

vi.mock('./howDoIGo', () => ({ playHref: vi.fn(), seeHref: vi.fn() }));
vi.mock('../../achievements', () => ({ unlockAchievement: vi.fn() }));
vi.mock('../core/ui', async (load) => ({ ...(await load<typeof import('../core/ui')>()), toast: vi.fn() }));

beforeEach(() => {
  vi.stubGlobal('document', new FakeDoc());
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('location', { hash: '#guide' });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** Clicks Play this level (button 0) or See how it's made (button 1) and holds its file read open. */
function start(which: 0 | 1 = 0) {
  let finish!: (href: string | undefined) => void;
  vi.mocked(which ? seeHref : playHref).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  const onGo = vi.fn();
  const buttons = questionButtons(
    { id: 'sample', title: 'Sample', kind: 'gameware', path: '', gam: null },
    { game: 'sample', gameTitle: 'Sample', id: 'door', q: 'Door?', level: 1, scene: 1, x: 0, y: 0 },
    onGo,
  ) as unknown as FakeEl;
  buttons.children[which].isConnected = true;
  buttons.children[which].fire('click');
  return { finish, onGo };
}

it('preserves navigation while a level is opening', async () => {
  const action = start();
  location.hash = '#home';
  action.finish('#old-level');
  await Promise.resolve();
  expect(location.hash).toBe('#home');
  expect(action.onGo).not.toHaveBeenCalled();
});

it('only opens the latest selected question', async () => {
  const first = start();
  const second = start();
  first.finish('#old-level');
  await Promise.resolve();
  expect(location.hash).toBe('#guide');
  second.finish('#new-level');
  await Promise.resolve();
  expect(location.hash).toBe('#new-level');
  expect(second.onGo).toHaveBeenCalledOnce();
});

it('discards a pending selection after leaving and returning to the Guide', async () => {
  const action = start();
  location.hash = '#home';
  window.dispatchEvent(new Event('hashchange'));
  location.hash = '#guide';
  action.finish('#old-level');
  await Promise.resolve();
  expect(location.hash).toBe('#guide');
  expect(action.onGo).not.toHaveBeenCalled();
});

it('earns Learn by looking only when See how it’s made opens the map', async () => {
  const played = start(0);
  played.finish('#level');
  await Promise.resolve();
  expect(unlockAchievement).not.toHaveBeenCalled();

  const failed = start(1);
  failed.finish(undefined);
  await Promise.resolve();
  expect(unlockAchievement).not.toHaveBeenCalled();

  const left = start(1);
  location.hash = '#home';
  window.dispatchEvent(new Event('hashchange'));
  left.finish('#map');
  await Promise.resolve();
  expect(unlockAchievement).not.toHaveBeenCalled();

  location.hash = '#guide';
  const seen = start(1);
  seen.finish('#map');
  await Promise.resolve();
  expect(location.hash).toBe('#map');
  expect(vi.mocked(unlockAchievement).mock.calls).toEqual([['learn-lesson']]);
});
