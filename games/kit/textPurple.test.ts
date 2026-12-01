// The ink advisory samples the background where PLAYGAME draws each line.
import { expect, it, vi } from 'vitest';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { encodeGif } from '@lewismoten/gamemaker-sandbox-engine/formats/gif';
import { readDisk } from '@lewismoten/gamemaker-sandbox-tools/kit/textfit';
import { inkFlagged, textPurpleOfGame } from './textPurple';

vi.mock('@lewismoten/gamemaker-sandbox-tools/kit/textfit', () => ({ readDisk: vi.fn() }));

it('flags black ink on a black strip and identifies the occupied line on the second page', () => {
  const game = newGame();
  game.scenes[0].files[2] = 'menu.gif';
  game.scenes[0].files[4] = 'story.txt';
  const palette = new Uint8Array(768);
  palette.fill(63, 3, 6);
  const pixels = new Uint8Array(320 * 200).fill(1);
  pixels.fill(0, 40 * 320, 48 * 320);
  vi.mocked(readDisk).mockReturnValue(
    new Map([
      ['scene.gam', serializeGame(game)],
      ['menu.gif', encodeGif({ width: 320, height: 200, pixels, palette })],
      ['story.txt', new TextEncoder().encode('\r\n' + 'Hello\r\n'.repeat(15) + 'Dark')],
    ]),
  );
  const [finding] = textPurpleOfGame('sample', '.', { 'color.rgb.purple': [20, 0, 0] });
  expect(inkFlagged(finding)).toBe(true);
  expect(finding).toMatchObject({ contrast: 1, paper: [0, 0, 0], where: 'menu 0:4 story.txt (line 17)' });
});

const listGame = (files: [string, Uint8Array][]) => {
  const game = newGame();
  game.scenes[0].files[4] = 'a.lst';
  vi.mocked(readDisk).mockReturnValue(new Map([['scene.gam', serializeGame(game)], ...files]));
};
const ascii = (s: string) => new TextEncoder().encode(s);

it('skips a slide list that names itself, with a warning, and keeps walking its siblings', () => {
  listGame([
    ['a.lst', ascii('a.lst\r\nb.txt')],
    ['b.txt', ascii('Hello')],
  ]);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const findings = textPurpleOfGame('sample', '.', {});
    expect(findings.map((f) => f.where)).toEqual(['menu 0:4 a.lst > b.txt (line 1)']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('a.lst > a.lst'));
  } finally {
    warn.mockRestore();
  }
});

it('walks a list named twice side by side, which is not a cycle', () => {
  listGame([
    ['a.lst', ascii('b.lst\r\nb.lst')],
    ['b.lst', ascii('c.txt')],
    ['c.txt', ascii('Hello')],
  ]);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const findings = textPurpleOfGame('sample', '.', {});
    expect(findings.map((f) => f.where)).toEqual(['menu 0:4 a.lst > b.lst > c.txt (line 1)', 'menu 0:4 a.lst > b.lst > c.txt (line 1)']);
    expect(warn).not.toHaveBeenCalled();
  } finally {
    warn.mockRestore();
  }
});

it('samples nothing after a NUL, where GWrite stops drawing', () => {
  const game = newGame();
  game.scenes[0].files[4] = 'story.txt';
  vi.mocked(readDisk).mockReturnValue(
    new Map([
      ['scene.gam', serializeGame(game)],
      ['story.txt', new Uint8Array([0x00, 0x41])],
    ]),
  );
  expect(textPurpleOfGame('sample', '.', {})).toEqual([]);
});
