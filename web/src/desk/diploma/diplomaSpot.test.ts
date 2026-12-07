// The desk's diploma frame follows a grade change while the desk is open: an earned diploma's tier
// (Graduate, Honor Graduate, Valedictorian) depends on the grades, and FLAGS SET GRADES or a better
// grade changes nothing else the frame listens to.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeWin } from '../../../test/fakeDom';
import { GRADES_CHANGED } from '../../achievements/courseGrades';
import { frameLook } from './frameLevel';
import { diplomaFrame } from './diplomaSpot';

const el = () => ({
  hidden: false,
  dataset: {} as Record<string, string>,
  innerHTML: '',
  title: '',
  append: vi.fn(),
  remove: vi.fn(),
  setAttribute: vi.fn(),
  getAttribute: () => '',
});
vi.mock('../../editor/core/ui', () => ({ h: () => el() }));
vi.mock('../props/propKit', () => ({ cover: () => el(), pressable: () => () => {} }));
vi.mock('../../editor/shell/homeDone', () => ({ loadFinished: async () => new Set(['graduation-diploma']) }));
vi.mock('./frameLevel', () => ({ frameLook: vi.fn(() => undefined) }));
vi.mock('./diplomaArt', () => ({ diplomaSvg: () => '' }));

afterEach(() => vi.unstubAllGlobals());

it('looks again when a grade changes, and stops listening when disposed', async () => {
  const win = new FakeWin();
  vi.stubGlobal('window', win);
  const dispose = diplomaFrame(() => {});
  await Promise.resolve();
  const before = vi.mocked(frameLook).mock.calls.length;
  win.fire(GRADES_CHANGED, {});
  await vi.waitFor(() => expect(frameLook).toHaveBeenCalledTimes(before + 1), { interval: 1 });
  dispose();
  expect(win.count(GRADES_CHANGED)).toBe(0);
});
