// levelPartners: which file a level scene pairs with another (a .mon with its .mbl), so a thumbnail
// draws a monster set with its own scene's monsters rather than the game's first .mon.
import { describe, expect, it } from 'vitest';
import type { Game } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { levelPartners } from './scenePalette';

const scene = (gametype: number, files: Record<number, string>) => {
  const all = new Array<string>(9).fill('');
  for (const [slot, f] of Object.entries(files)) all[Number(slot)] = f;
  return { gametype, files: all };
};
const game = (scenes: ReturnType<typeof scene>[]) => ({ scenes }) as unknown as Game;

describe('levelPartners', () => {
  const g = game([
    scene(0, { 3: 'TITLE.MON', 4: 'TITLE.MBL' }), // not a level: ignored
    scene(10, { 1: 'A.MAP', 3: 'PENGUIN.MON', 4: 'PENGUIN.MBL' }),
    scene(10, { 1: 'B.MAP', 3: 'PENWATER.MON', 4: 'PENWATER.MBL' }),
    scene(10, { 1: 'C.MAP', 3: 'PENMAZE.MON' }), // slot 4 blank: carries PENWATER.MBL forward
  ]);

  it("finds the scene's own partner, case-insensitively", () => {
    expect(levelPartners(g, 'penwater.mbl', 4, 3)).toEqual(['PENWATER.MON', 'PENMAZE.MON']);
    expect(levelPartners(g, 'penguin.mon', 3, 4)).toEqual(['PENGUIN.MBL']);
  });

  it('carries blank slots forward as PLAYGAME does', () => {
    expect(levelPartners(g, 'PENMAZE.MON', 3, 4)).toEqual(['PENWATER.MBL']);
  });

  it('ignores non-level scenes and unknown files', () => {
    expect(levelPartners(g, 'TITLE.MBL', 4, 3)).toEqual([]);
    expect(levelPartners(g, 'NONE.MBL', 4, 3)).toEqual([]);
  });
});
