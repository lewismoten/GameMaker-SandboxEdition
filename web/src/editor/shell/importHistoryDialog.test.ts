// Import history's Undo clear survives a restore this browser would not save: the button stays
// Undo clear and a later try brings the list back, instead of losing the cleared records.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeDoc, type FakeEl } from '../../../test/fakeDom';
import { importHistory, recordImport } from '../../imported/importHistory';
import { showImportHistory } from './importHistoryDialog';

const find = (el: FakeEl, ok: (e: FakeEl) => boolean): FakeEl | undefined => (ok(el) ? el : el.children.map((c) => find(c, ok)).find(Boolean));
const text = (el: FakeEl): string => el.textContent || el.children.map(text).join('');

let store: Map<string, string>;
let refuse: boolean;
beforeEach(() => {
  store = new Map();
  refuse = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuse) throw new DOMException('full', 'QuotaExceededError');
      store.set(k, v);
    },
  });
  vi.stubGlobal('document', new FakeDoc());
});
afterEach(() => vi.unstubAllGlobals());

it('keeps Undo clear when the restore is not saved, and restores on a later try', () => {
  recordImport({ at: 1, source: 'a.zip', added: 1, skipped: 0, failed: [] });
  recordImport({ at: 2, source: 'b.zip', added: 0, skipped: 0, failed: ['B.GAM: damaged'] });
  void showImportHistory();
  const dlg = (document as unknown as FakeDoc).body.children.find((c) => c.tag === 'dialog')!;
  const button = find(dlg, (e) => e.tag === 'button' && e.className === 'danger')!;
  const list = find(dlg, (e) => e.attrs['data-list-area'] === 'imports')!;

  button.fire('click');
  expect(importHistory()).toEqual([]);
  expect(button.textContent).toBe('Undo clear');

  refuse = true; // storage full: the Undo's write is refused
  button.fire('click');
  expect(importHistory()).toEqual([]);
  expect(button.textContent).toBe('Undo clear');
  expect(button.className).toBe('');
  expect(text(list)).toContain('Could not bring the list back');

  refuse = false;
  button.fire('click');
  expect(importHistory().map((r) => r.at)).toEqual([2, 1]);
  expect(button.textContent).toBe('Clear history');
  expect(button.className).toBe('danger');
});

it('drops the cleared state after a restore that is saved, so Clear history clears again', () => {
  recordImport({ at: 1, source: 'a.zip', added: 1, skipped: 0, failed: [] });
  void showImportHistory();
  const dlg = (document as unknown as FakeDoc).body.children.find((c) => c.tag === 'dialog')!;
  const button = find(dlg, (e) => e.tag === 'button' && e.className === 'danger')!;
  const list = find(dlg, (e) => e.attrs['data-list-area'] === 'imports')!;

  button.fire('click');
  button.fire('click'); // Undo clear, saved
  expect(importHistory().map((r) => r.at)).toEqual([1]);
  expect(button.textContent).toBe('Clear history');
  expect(text(list)).not.toContain('Could not bring the list back');

  button.fire('click'); // a fresh Clear, not a second Undo
  expect(importHistory()).toEqual([]);
  expect(button.textContent).toBe('Undo clear');
});

it('keeps the list and offers no Undo when the clear is not saved', () => {
  recordImport({ at: 1, source: 'a.zip', added: 1, skipped: 0, failed: [] });
  void showImportHistory();
  const dlg = (document as unknown as FakeDoc).body.children.find((c) => c.tag === 'dialog')!;
  const button = find(dlg, (e) => e.tag === 'button' && e.className === 'danger')!;
  const failure = find(dlg, (e) => text(e).startsWith('Could not clear'))! as FakeEl & { hidden?: boolean };
  expect(failure.hidden).toBe(true);

  refuse = true; // the empty list is refused, so the record stays
  button.fire('click');
  expect(importHistory().map((r) => r.at)).toEqual([1]);
  expect(text(button)).toBe('Clear history');
  expect(failure.hidden).toBe(false);

  refuse = false;
  button.fire('click');
  expect(importHistory()).toEqual([]);
  expect(button.textContent).toBe('Undo clear');
  expect(failure.hidden).toBe(true);
  button.fire('click'); // Undo brings back one copy, not two
  expect(importHistory().map((r) => r.at)).toEqual([1]);
});

it('announces Clear and Undo clear in one live region that was there from the start', () => {
  recordImport({ at: 1, source: 'a.zip', added: 1, skipped: 0, failed: [] });
  void showImportHistory();
  const dlg = (document as unknown as FakeDoc).body.children.find((c) => c.tag === 'dialog')!;
  const button = find(dlg, (e) => e.tag === 'button' && e.className === 'danger')!;
  const live = (): FakeEl[] => {
    const out: FakeEl[] = [];
    const walk = (e: FakeEl) => {
      if (e.attrs.role === 'status') out.push(e);
      e.children.forEach(walk);
    };
    walk(dlg);
    return out;
  };
  const region = live();
  expect(region).toHaveLength(1);
  expect(text(region[0])).toBe('');

  button.fire('click');
  expect(live()).toEqual(region); // the list's own "Cleared." line is not a second region
  expect(text(region[0])).toContain('Cleared. Undo clear');

  button.fire('click');
  expect(text(region[0])).toBe('The list is back.');
});
