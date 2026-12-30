// Cast progress labels listen for saves and heart finds only during their own visit.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeDoc, FakeWin } from '../../test/fakeDom';
import { heartProgress, joeAllAlong } from './progress';
import { TIN_HEARTS_CHANGED } from './deskHearts';
import { SAVES_CHANGED } from '../project/storage';

afterEach(() => vi.unstubAllGlobals());

it('releases both labels on leave without waiting for another save or heart find', () => {
  const win = new FakeWin();
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', new FakeDoc());
  const events = [TIN_HEARTS_CHANGED, SAVES_CHANGED, 'storage'];
  for (let visit = 0; visit < 3; visit++) {
    const life = new AbortController();
    heartProgress(life.signal);
    joeAllAlong(life.signal);
    expect(events.map((event) => win.count(event))).toEqual([2, 2, 2]);
    life.abort();
    expect(events.map((event) => win.count(event))).toEqual([0, 0, 0]);
  }
});
