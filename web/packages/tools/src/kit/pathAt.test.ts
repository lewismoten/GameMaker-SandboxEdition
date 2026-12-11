// The path interpolation used by game builders and routes.
import { describe, expect, it } from 'vitest';
import { pathAt } from './pathAt';

describe('pathAt', () => {
  it('rejects an empty path with a clear error', () => {
    expect(() => pathAt([], 10)).toThrow('pathAt requires at least one point');
  });

  it('interpolates on descending segments, including their endpoints', () => {
    const path: [number, number][] = [
      [10, 2],
      [6, 6],
      [2, 4],
    ];
    expect(pathAt(path, 10)).toBe(2);
    expect(pathAt(path, 8)).toBe(4);
    expect(pathAt(path, 6)).toBe(6);
    expect(pathAt(path, 4)).toBe(5);
  });

  it('uses the final column outside the path and handles a horizontal segment', () => {
    expect(
      pathAt(
        [
          [10, 2],
          [10, 5],
        ],
        10,
      ),
    ).toBe(5);
    expect(
      pathAt(
        [
          [10, 2],
          [6, 6],
        ],
        12,
      ),
    ).toBe(6);
    expect(
      pathAt(
        [
          [10, 2],
          [6, 6],
        ],
        1,
      ),
    ).toBe(6);
    expect(pathAt([[4, 7]], 4)).toBe(7);
  });
});
