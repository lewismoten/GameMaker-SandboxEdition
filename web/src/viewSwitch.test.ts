// The DOS link follows the current disk when used from either of the other views.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeDoc, type FakeEl } from '../test/fakeDom';
import { viewSwitch } from './viewSwitch';

afterEach(() => vi.unstubAllGlobals());

it.each(['desk', 'web'] as const)('opens the selected disk in DOS from %s', (current) => {
  vi.stubGlobal('document', new FakeDoc());
  let disk: string | undefined;
  const nav = viewSwitch(current, () => disk) as unknown as FakeEl;
  const dos = nav.children.find((link) => link.dataset.view === 'dos')!;
  for (const [selection, href] of [
    ['project:my+game', './dos.html?project=my%2Bgame'],
    ['cd:sample', './dos.html?game=sample'],
    [undefined, './dos.html'],
  ] as const) {
    disk = selection;
    dos.fire('click');
    expect(dos).toHaveProperty('href', href);
  }
});
