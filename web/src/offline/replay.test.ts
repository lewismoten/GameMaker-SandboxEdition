// Replay markers and module URLs must distinguish archived pages from ordinary deployments.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inArchiveReplay } from './replay';

describe('inArchiveReplay', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is false on a normal host', () => {
    vi.stubGlobal('window', {});
    expect(inArchiveReplay()).toBe(false);
  });
  it.each(['', 'id_', 'js_'])('recognizes an archived module with the "%s" replay modifier', (modifier) => {
    vi.stubGlobal('window', {});
    expect(inArchiveReplay(`https://web.archive.org/web/20261125070000${modifier}/https://example.org/assets/main.js`)).toBe(true);
  });
  it.each([
    'https://example.org/web/20261125070000/assets/main.js',
    'https://example.org/web/20261125070000js_/assets/main.js',
    'https://web.archive.org.example.org/web/20261125070000/assets/main.js',
    'https://example.org/assets/main.js?replay=https://web.archive.org/web/20261125070000/',
    'https://web.archive.org/assets/main.js',
  ])('keeps offline support for the ordinary module %s', (url) => {
    vi.stubGlobal('window', {});
    expect(inArchiveReplay(url)).toBe(false);
  });
  it("is true when the replay's globals exist", () => {
    vi.stubGlobal('window', { _WBWombat: () => undefined });
    expect(inArchiveReplay()).toBe(true);
    vi.stubGlobal('window', { __wm: {} });
    expect(inArchiveReplay()).toBe(true);
  });
});
