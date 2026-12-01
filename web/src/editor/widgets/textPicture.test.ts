// The text-screen thumbnail's ink: the player's preferred color if it reads against color 0, else the nearest that does, else white on black.
import { describe, expect, it } from 'vitest';
import { TEXT_TILE, textColors, textPicture, textTilePicture } from './textPicture';

describe('textColors', () => {
  it('keeps the stock purple when it shows against the background', () => {
    const pal = new Uint8Array(768);
    pal.set([50, 10, 50], 3 * 5);
    expect(textColors(pal).ink).toBe(5);
  });
  it('picks the nearest readable color to the preferred one', () => {
    const pal = new Uint8Array(768);
    pal.set([0, 0, 5], 3 * 9);
    pal.set([63, 63, 63], 3 * 8);
    pal.set([40, 40, 0], 3 * 7);
    expect(textColors(pal, [63, 60, 63]).ink).toBe(8);
    expect(textColors(pal, [38, 38, 0]).ink).toBe(7);
  });
  it('draws white on black when nothing reads', () => {
    const c = textColors(new Uint8Array(768));
    expect(c.ink).toBe(1);
    expect(Array.from(c.palette.slice(3, 6))).toEqual([63, 63, 63]);
  });
});

describe('textTilePicture', () => {
  it('preserves every pixel of the glyph in column 16, row 12', () => {
    const bytes = new TextEncoder().encode(
      Array(12)
        .fill('A'.repeat(15) + 'H')
        .join('\r\n'),
    );
    const page = textPicture(bytes, 3);
    const tile = textTilePicture(bytes, 3);
    const expected = [];
    const actual = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        expected.push(page[(40 + 11 * 8 + y) * 320 + 40 + 15 * 8 + x]);
        actual.push(tile[(11 * 8 + y) * TEXT_TILE.width + 15 * 8 + x]);
      }
    }
    expect(expected).toContain(3);
    expect(actual).toEqual(expected);
  });

  it('shows the top left of the first page at full size, with the first glyphs inside the tile', () => {
    const bytes = new TextEncoder().encode('HELLO WORLD\r\nSECOND LINE');
    const tile = textTilePicture(bytes, 3);
    expect(tile.length).toBe(TEXT_TILE.width * TEXT_TILE.height);
    const page = textPicture(bytes, 3);
    expect(tile[1]).toBe(page[40 * 320 + 40 + 1]);
    expect(tile.some((v) => v === 3)).toBe(true);
  });
});

it('includes text after blank lines and indentation', () => {
  expect(textTilePicture(new TextEncoder().encode('\r\n'.repeat(13) + ' '.repeat(17) + 'TITLE'), 3)).toContain(3);
});
