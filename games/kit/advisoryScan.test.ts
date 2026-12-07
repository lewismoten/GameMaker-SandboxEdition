// Check how the advisory scan reports findings, failed inspections and clean runs.
import { describe, expect, it } from 'vitest';
import { scanGames, summarizeScan } from './advisoryScan';

describe('advisory scan', () => {
  it('does not report none when an audit throws', () => {
    const scan = scanGames(['a'], () => {
      throw new Error('bad disk');
    });
    expect(summarizeScan(scan, (l) => `pages in ${l}`)).toBe('not inspected: a (bad disk)');
  });
  it('reports flags and errors together, none only when clean', () => {
    const scan = scanGames(['a', 'b', 'c'], (id) => {
      if (id === 'b') throw new Error('x');
      return id === 'a' ? 2 : 0;
    });
    expect(summarizeScan(scan, (l) => `pages in ${l}`)).toBe('pages in a 2; not inspected: b (x)');
    expect(
      summarizeScan(
        scanGames(['a'], () => 0),
        () => '',
      ),
    ).toBe('none');
  });
});
