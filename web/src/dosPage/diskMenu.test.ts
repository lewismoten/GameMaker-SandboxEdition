// The disk list releases its capture handler on close.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeDoc, FakeEl, FakeWin } from '../../test/fakeDom';

vi.mock('../retro/dos/disks', () => ({ loadDisks: async () => [] }));
import { diskMenu } from './diskMenu';

afterEach(() => vi.unstubAllGlobals());

it('frees the key listener and refocuses its button when closed', async () => {
  const doc = new FakeDoc();
  const win = new FakeWin();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  const host = { pc: () => undefined, on: async () => undefined, atPrompt: async () => undefined, command: async () => {}, say: () => {} };
  const menu = diskMenu(host);
  doc.body.append(menu.button as unknown as FakeEl);
  const dialog = doc.body.children.find((c) => c.tag === 'dialog')!;
  (menu.button as unknown as { fire(t: string): void }).fire('click');
  await vi.waitFor(() => expect(dialog.open).toBe(true), { interval: 1 });
  expect(win.count('keydown')).toBe(1);
  dialog.close();
  expect(win.count('keydown')).toBe(0);
  expect(doc.activeElement).toBe(menu.button);
});
