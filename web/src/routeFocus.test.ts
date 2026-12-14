import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimNavigationFocus, takeNavigationFocus, viewChanged } from './routeFocus';

describe('route focus rules', () => {
  it('a new page counts, other parts of the same page do not', () => {
    expect(viewChanged('#/', '#/help')).toBe(true);
    expect(viewChanged('#/p/a/x.map', '#/p/b/x.map')).toBe(true);
    expect(viewChanged('#/p/a/x.map?x=1', '#/p/a/x.map?x=2')).toBe(false);
    expect(viewChanged('#/p/a/x.map', '#/p/a/y.gam')).toBe(false);
    expect(viewChanged('#/', '#/?tab=starter')).toBe(false);
  });

  describe('a navigation claimed after asynchronous work', () => {
    afterEach(() => vi.unstubAllGlobals());
    const change = (from: string, to: string) => ({ oldURL: from, newURL: to }) as HashChangeEvent;

    it('focuses the new page once, for that change only', () => {
      vi.stubGlobal('location', { href: 'http://x/#/' });
      claimNavigationFocus('#/p/new');
      expect(takeNavigationFocus(change('http://x/#/', 'http://x/#/p/other'))).toBe(false);
      claimNavigationFocus('#/p/new');
      expect(takeNavigationFocus(change('http://x/#/', 'http://x/#/p/new'))).toBe(true);
      expect(takeNavigationFocus(change('http://x/#/', 'http://x/#/p/new'))).toBe(false);
    });

    it('claims nothing when already there', () => {
      vi.stubGlobal('location', { href: 'http://x/#/p/new' });
      claimNavigationFocus('#/p/new');
      expect(takeNavigationFocus(change('http://x/#/', 'http://x/#/p/new'))).toBe(false);
    });
  });
});
