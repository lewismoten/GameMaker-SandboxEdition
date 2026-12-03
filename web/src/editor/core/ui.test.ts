// A modal keeps Escape to itself, so the screen underneath doesn't also react to it. A later
// notice doesn't wipe an error before it can be read.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeDoc } from '../../../test/fakeDom';
import { crowdedOut, modal } from './ui';

afterEach(() => vi.unstubAllGlobals());

it('stops Escape at the dialog and resolves undefined on cancel', async () => {
  const doc = new FakeDoc();
  vi.stubGlobal('document', doc);
  const p = modal('First', () => doc.createTextNode('Body') as never);
  const dlg = doc.body.children.find((c) => c.tag === 'dialog')!;
  expect(dlg.open).toBe(true);
  expect((dlg.fire('keydown', { key: 'Escape' }) as { stopped: boolean }).stopped).toBe(true);
  expect((dlg.fire('keydown', { key: 'a' }) as { stopped: boolean }).stopped).toBe(false);
  dlg.fire('cancel');
  expect(await p).toBeUndefined();
  expect(dlg.open).toBe(false);
});

it('keeps the newest error when a later notice crowds the pile', () => {
  // a phone keeps one: "Could not add X" then "Added 2 files." shows both
  expect(crowdedOut(['error', 'info'], 1)).toEqual([]);
  expect(crowdedOut(['info', 'info'], 1)).toEqual([0]);
  // only the newest error is held; older ones and older info still go
  expect(crowdedOut(['error', 'info', 'error', 'info'], 1)).toEqual([0, 1]);
  expect(crowdedOut(['error', 'info', 'info', 'info', 'info'], 3)).toEqual([1]);
  expect(crowdedOut(['info', 'error'], 3)).toEqual([]);
});
