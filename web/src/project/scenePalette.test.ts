// levelPartners: which file a level scene pairs with another (a .mon with its .mbl), so a thumbnail
// draws a monster set with its own scene's monsters rather than the game's first .mon. scenePalette:
// a file stored under its CD alias still counts the scenes that name it, and pairs with its block set and
// monster partner.
import { describe, expect, it } from 'vitest';
import type { Game } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { levelPartners, mapBlockSets, scenePalette } from './scenePalette';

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

describe('CD aliases in level pairing', () => {
  // A-J's Quest names a-j#1.map, a-j.mon and a-j.mbl; the CD stores them as a_j_1.map, a_j.mon and a_j.mbl
  const g = game([scene(10, { 1: 'a-j#1.map', 2: 'a-j.bbl', 3: 'a-j.mon', 4: 'a-j.mbl' })]);
  const stored = new GameFiles(['a_j_1.map', 'a_j.bbl', 'a_j.mon', 'a_j.mbl'].map((n) => [n, new Uint8Array(1)] as [string, Uint8Array]));

  it('finds the block set and monster partner of a file stored under its alias', () => {
    expect(mapBlockSets(g, 'a_j_1.map', stored)).toEqual(['a-j.bbl']);
    expect(levelPartners(g, 'a_j.mbl', 4, 3, stored)).toEqual(['a-j.mon']);
    expect(levelPartners(g, 'a_j.mon', 3, 4, stored)).toEqual(['a-j.mbl']);
  });

  it('matches by spelling alone without the files', () => {
    expect(mapBlockSets(g, 'a_j_1.map')).toEqual([]);
    expect(mapBlockSets(g, 'A-J#1.MAP')).toEqual(['a-j.bbl']);
  });
});

describe('scenePalette', () => {
  // a palette that shows something: every entry a different gray, shifted so two palettes differ
  const pal = (shift: number) => Uint8Array.from({ length: 768 }, (_, i) => (Math.floor(i / 3) + shift) % 64);

  it('matches a file stored under its CD alias (orb-l1.chr kept as orb_l1.chr)', () => {
    const files = new GameFiles([
      ['orb-pal.pal', pal(0)],
      ['orbl3.pal', pal(7)],
      ['orb_l1.chr', new Uint8Array(1)],
      ['orb_l3.chr', new Uint8Array(1)],
    ]);
    const g = game([
      scene(10, { 0: 'orb-pal.pal', 5: 'orb-l1.chr' }),
      scene(10, { 0: 'orbl3.pal', 5: 'orb-l3.chr' }),
      scene(10, { 0: 'orbl3.pal', 5: 'orb-l3.chr' }),
    ]);
    expect(scenePalette(files, g, 'orb_l1.chr').source).toBe('orb-pal.pal');
    expect(scenePalette(files, g, 'orb_l3.chr').source).toBe('orbl3.pal');
  });
});
