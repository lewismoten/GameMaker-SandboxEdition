// The states of one place printed as one Level Map: which levels merge (the same map, a nearly
// identical one; not a similar one, a renumbered one or another part of the map), and that every
// state's marks survive. Then real disks: Depth Perception's near and far planes, Teddy 2's Main
// Street, and the places that must stay apart (Maximus's ocean planets, Noodle Observatory's shafts).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADVTYPE, parseGame, type Game, type Scene } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { MLEN, MWID } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { levelsOf, type Level } from './levelMapLayout';
import { mergeStates, samePlace } from './levelStates';
import { VIEWS, SECRETS } from './levelMetadata';
import { listedRoomHints } from './levelRoomHints';
import type { LevelViews } from './levelViews';

const scene = (desc: string, files: string[], links: [number, number, number][] = []): Scene =>
  ({
    gametype: ADVTYPE,
    pos: { x: 0, y: 0 },
    desc,
    files,
    numLinks: links.length,
    links: links.map(([toScene, fx, fy]) => ({ toScene, from: { x: fx, y: fy }, to: { x: 0, y: 0 } })),
  }) as unknown as Scene;

/** 0 and 1 unused; 2 near, 3 far (each pulls focus to the other at 12,10; both leave for 4 at 20,10); 4 next. */
const game = {
  scenes: [
    scene('', []),
    scene('', []),
    scene(
      '1. Near: Garden',
      ['a.pal', 'near.map', 'near.bbl'],
      [
        [3, 12, 10],
        [4, 20, 10],
      ],
    ),
    scene(
      '1. Far: Garden',
      ['a.pal', 'far.map', 'far.bbl'],
      [
        [2, 12, 10],
        [4, 20, 10],
        [5, 15, 12],
      ],
    ),
    scene('2. Next', ['b.pal', 'b.map', 'b.bbl']),
    scene('Hidden room', ['a.pal', 'far.map', 'far.bbl']),
  ],
} as unknown as Game;

/** A 30 x 12 room of block 1 walls with block 2 floor, padded with block 0. */
function room(): Uint8Array {
  const cells = new Uint8Array(MLEN * MWID);
  for (let y = 5; y < 17; y++) for (let x = 5; x < 35; x++) cells[y * MLEN + x] = y === 5 || y === 16 || x === 5 || x === 34 ? 1 : 2;
  return cells;
}

/** `n` cells of the room changed to block 3. */
function changed(n: number): Uint8Array {
  const cells = room();
  for (let k = 0; k < n; k++) cells[(6 + Math.floor(k / 28)) * MLEN + 6 + (k % 28)] = 3;
  return cells;
}

const level = (scenes: number[], map: string, bbl: string, cells: Uint8Array, marks: Level['marks'] = [], area = { x: 4, y: 4, w: 32, h: 14 }): Level => ({
  group: { map, bbl, scenes },
  cells,
  area,
  whole: area,
  marks,
  name: game.scenes[scenes[0]].desc,
  scene: scenes[0],
});

const mark = (kind: 'start' | 'exit' | 'end', x: number, y: number, scenes: number[]): Level['marks'][number] => ({ kind, x, y, w: 1, h: 1, scenes });

function wrapped(scene: number, x: number, marks: Level['marks']): Level {
  const area = { x, y: 5, w: MLEN, h: 12 };
  return { ...level([scene], 'street.map', 'near.bbl', room(), marks, area), unrolled: { box: [x, 5, MLEN, 12], loops: [false, false] } };
}

describe('one Level Map for the states of one place', () => {
  it('merges the same map in another block set, and a copy with a few blocks changed', () => {
    expect(samePlace(level([2], 'near.map', 'near.bbl', room()), level([3], 'near.map', 'far.bbl', room()))).toBe(true);
    // 4% of the 360 room cells changed: still the same place
    expect(samePlace(level([2], 'near.map', 'near.bbl', room()), level([3], 'far.map', 'near.bbl', changed(14)))).toBe(true);
  });

  it('keeps apart a similar map, one built alike from other blocks, and another part of the same map', () => {
    // When both files differ, even a 4% change can conceal a different route.
    expect(samePlace(level([2], 'near.map', 'near.bbl', room()), level([3], 'far.map', 'far.bbl', changed(14)))).toBe(false);
    // 10% changed: a different level that looks like it
    expect(samePlace(level([2], 'near.map', 'near.bbl', room()), level([3], 'far.map', 'far.bbl', changed(36)))).toBe(false);
    // the same layout from other block numbers
    const renumbered = room().map((b) => (b ? b + 10 : 0));
    expect(samePlace(level([2], 'near.map', 'near.bbl', room()), level([3], 'far.map', 'far.bbl', renumbered))).toBe(false);
    // one map file, seen in two places that don't overlap
    expect(
      samePlace(
        level([2], 'near.map', 'near.bbl', room(), [], { x: 4, y: 4, w: 12, h: 14 }),
        level([3], 'near.map', 'far.bbl', room(), [], { x: 22, y: 4, w: 14, h: 14 }),
      ),
    ).toBe(false);
    // A broad scan of a second track can overlap most of the first without being the same place.
    expect(
      samePlace(
        level([2], 'near.map', 'near.bbl', room(), [], { x: 1, y: 0, w: 24, h: 100 }),
        level([3], 'near.map', 'far.bbl', room(), [], { x: 8, y: 0, w: 61, h: 100 }),
      ),
    ).toBe(false);
    // a course or a map that wraps stays its own
    const course = { ...level([3], 'near.map', 'far.bbl', room()), unrolled: { box: [0, 0, 100, 100], loops: [true, false] } } as Level;
    expect(samePlace(level([2], 'near.map', 'near.bbl', room()), course)).toBe(false);
  });

  it('merges two single wrapped laps only when the whole maps match, not just the strip each shows', () => {
    const lap = (scenes: number[], map: string, cells: Uint8Array) =>
      ({ ...level(scenes, map, 'near.bbl', cells, [], { x: 0, y: 5, w: MLEN, h: 12 }), unrolled: { box: [0, 5, MLEN, 12], loops: [false, false] } }) as Level;
    // the same room, and the same room with something built far below the strip each lap shows
    const below = room();
    for (let x = 0; x < MLEN; x++) for (let y = 40; y < 60; y++) below[y * MLEN + x] = 4;
    expect(samePlace(lap([2], 'near.map', room()), lap([3], 'far.map', room()))).toBe(true);
    expect(samePlace(lap([2], 'near.map', room()), lap([3], 'far.map', below))).toBe(false);
  });

  it('includes later whole rows and the full extent of a later mark on the first room’s lap', () => {
    const cut = wrapped(2, 60, [mark('start', 110, 10, [2])]);
    const lap = wrapped(3, 10, [{ ...mark('exit', 59, 20, [4]), w: 2, h: 3 }]);
    lap.mapMarks = lap.marks;
    lap.whole = { x: 0, y: 2, w: MLEN, h: 18 };
    const [merged] = mergeStates(game, [cut, lap]);
    expect(merged.mapMarks).toBeUndefined();
    expect(merged.marks).toContainEqual(expect.objectContaining({ kind: 'exit', x: 159, y: 20, w: 2, h: 3 }));
    expect(merged.whole).toEqual({ x: 60, y: 2, w: MLEN + 1, h: 21 });
  });

  it('moves a room cut’s lap marks onto the raw map when the first lap supplies map marks', () => {
    const lap = wrapped(2, 95, [mark('start', 110, 10, [2])]);
    lap.mapMarks = [mark('start', 10, 10, [2])];
    lap.whole = { x: 5, y: 5, w: 30, h: 12 };
    const cut = wrapped(3, 100, [{ ...mark('exit', 190, 130, [4]), w: 2 }]);
    const [merged] = mergeStates(game, [lap, cut]);
    expect(merged.mapMarks?.map(showMark)).toEqual(['start@10,10>2', 'exit@90,30>4']);
    expect(merged.marks.map(showMark)).toEqual(['start@110,10>2', 'exit@190,130>4']);
    expect(merged.whole).toEqual({ x: 0, y: 5, w: MLEN, h: 26 });
  });

  it('uses the earliest scene to group overlapping matches in either input order', () => {
    const rooms = [0, 12, 24].map((n, i) => level([i + 2], 'street.map', 'near.bbl', changed(n)));
    const membership = (ls: Level[]) =>
      mergeStates(game, ls)
        .map((l) => l.group.scenes.join('+'))
        .sort();
    expect(membership(rooms)).toEqual(['2+3', '4']);
    expect(membership([...rooms].reverse())).toEqual(['2+3', '4']);
  });

  it('prints one map: every scene, the union of the views, drawn from the first state, with what differs', () => {
    const near = level([2], 'near.map', 'near.bbl', room(), [], { x: 4, y: 4, w: 20, h: 14 });
    const far = level([3, 5], 'far.map', 'far.bbl', changed(2), [], { x: 10, y: 4, w: 26, h: 14 });
    const other = level([4], 'b.map', 'b.bbl', changed(100));
    const out = mergeStates(game, [near, other, far]);
    expect(out).toHaveLength(2);
    const [one] = out;
    expect(one.group.scenes).toEqual([2, 3, 5]);
    expect(one.group.bbl).toBe('near.bbl');
    expect(one.scene).toBe(2);
    expect(one.area).toEqual({ x: 4, y: 4, w: 32, h: 14 });
    expect(one.states).toBe(2);
    expect(one.name).toBe('1. Near: Garden');
    expect(one.note).toBe('near and far: one place, a block set each and 2 blocks change; drawn as near');
    expect(out[1]).toBe(other);
  });

  it('keeps every state’s marks: those on the same blocks joined, a way out only one state has saying which', () => {
    const near = level([2], 'near.map', 'near.bbl', room(), [mark('start', 11, 10, [2]), mark('exit', 12, 10, [3]), mark('exit', 20, 10, [4])]);
    const far = level([3, 5], 'far.map', 'far.bbl', room(), [
      mark('start', 13, 10, [3]),
      mark('exit', 12, 10, [2]),
      mark('exit', 20, 10, [4]),
      mark('exit', 15, 12, [5]),
    ]);
    const [one] = mergeStates(game, [near, far]);
    const show = (m: Level['marks'][number]) => `${m.kind} ${m.x},${m.y} ${m.scenes.join(',')}${m.text ? ` "${m.text}"` : ''}`;
    expect(one.marks.map(show)).toEqual(['start 11,10 2', 'start 13,10 3', 'exit 12,10 2,3', 'exit 20,10 4', 'exit 15,12 5 "5 from far"']);
  });

  it('leaves a level with no other state as it was', () => {
    const only = level([4], 'b.map', 'b.bbl', room());
    expect(mergeStates(game, [only])[0]).toBe(only);
  });
});

describe('Depth Perception', () => {
  it('prints each world once, its near and far planes together, every mark of both kept', () => {
    const id = 'depth';
    const v = (VIEWS as unknown as LevelViews)[id];
    const dir = join(__dirname, '../../../../games', id, 'disk');
    const files = new Map(readdirSync(dir).map((n) => [n.toLowerCase(), new Uint8Array(readFileSync(join(dir, n)))]));
    const g = parseGame(files.get('depth.gam')!);
    const levels = levelsOf(g, { get: (n) => files.get(n.toLowerCase()) }, (SECRETS as Record<string, Record<string, number[]>>)[id], v.maps, v.unrolled ?? {});
    const out = mergeStates(g, levels);
    expect(out.map((l) => l.group.scenes)).toEqual([
      [2, 3, 4],
      [5, 6, 7],
      [8, 9, 10, 20],
      [11, 12, 13],
      [14, 15, 16],
      [17, 18, 19],
    ]);
    for (const l of out) {
      expect(l.note).toMatch(/^near and far: one place, a block set each/);
      // every mark of every plane is on the merged map, at its place, with its scenes
      for (const m of levels.filter((x) => x.group.scenes.every((n) => l.group.scenes.includes(n))).flatMap((x) => x.marks))
        expect(l.marks.some((o) => o.kind === m.kind && o.x === m.x && o.y === m.y && m.scenes.every((n) => o.scenes.includes(n)))).toBe(true);
    }
  });
});

describe('Virus Blaster', () => {
  it('keeps the Address Bus and the Cache as separate maps', () => {
    const id = 'blaster';
    const v = (VIEWS as unknown as LevelViews)[id];
    const dir = join(__dirname, '../../../../games', id, 'disk');
    const files = new Map(readdirSync(dir).map((n) => [n.toLowerCase(), new Uint8Array(readFileSync(join(dir, n)))]));
    const g = parseGame(files.get('blaster.gam')!);
    const levels = levelsOf(
      g,
      { get: (n) => files.get(n.toLowerCase()) },
      (SECRETS as Record<string, Record<string, number[]>>)[id],
      v.maps,
      v.unrolled ?? {},
      {},
      v.courses ?? {},
    );
    const out = mergeStates(g, levels);
    expect(out.find((l) => l.group.scenes.includes(9))?.group.scenes).toEqual([9]);
    expect(out.find((l) => l.group.scenes.includes(11))?.group.scenes).toEqual([11]);
    // the Cache shows its own shaft (x 51-68), as the Chipset and Bad Sectors do, not the tin
    // heart's screen in the Address Bus's shaft on the same map
    const cache = out.find((l) => l.group.scenes.includes(11))!.area;
    expect(cache.x).toBeGreaterThanOrEqual(51);
    expect(cache.x + cache.w).toBeLessThanOrEqual(69);
  });
});

/** Build a game's levels from its disk, the views recorded from its walkthrough and its room hints, as levelMaps.ts does. */
function realLevels(id: string) {
  const v = (VIEWS as unknown as LevelViews)[id];
  const dir = join(__dirname, '../../../../games', id, 'disk');
  const files = new Map(readdirSync(dir).map((n) => [n.toLowerCase(), new Uint8Array(readFileSync(join(dir, n)))]));
  const gam = [...files.keys()].find((n) => n.endsWith('.gam'))!;
  const g = parseGame(files.get(gam)!);
  return {
    g,
    levels: levelsOf(
      g,
      { get: (n) => files.get(n.toLowerCase()) },
      (SECRETS as Record<string, Record<string, number[]>>)[id],
      v.maps,
      v.unrolled ?? {},
      listedRoomHints(id),
      v.courses ?? {},
    ),
  };
}

const showMark = (m: Level['marks'][number]) => `${m.kind}@${m.x},${m.y}>${m.scenes.join(',')}`;

describe('Teddy 2', () => {
  it('prints both visits to Main Street together, keeping the den separate and every mark on both views', () => {
    const { g, levels } = realLevels('teddy2');
    const out = mergeStates(g, levels);
    const street = out.find((l) => l.group.scenes.includes(3))!;
    expect(street.group.scenes).toEqual([3, 12, 13]);
    expect(street.area.w).toBe(100);
    const all = ['start@95,39>12', 'start@107,39>3', 'start@178,39>13', 'exit@178,39>4,13', 'exit@97,41>11'];
    expect(street.marks.map(showMark)).toEqual(all);
    // "Every block of the map" draws `whole` with mapMarks ?? marks (levelMaps.ts): all five,
    // the way out to 13 included, inside what it draws
    const every = street.mapMarks ?? street.marks;
    expect(every.map(showMark)).toEqual(all);
    const w = street.whole;
    expect(w).toEqual({ x: 86, y: 0, w: MLEN, h: 73 });
    for (const m of every) expect(m.x >= w.x && m.x < w.x + w.w && m.y >= w.y && m.y < w.y + w.h).toBe(true);
    expect(out.find((l) => l.group.scenes.includes(11))?.group.scenes).toEqual([11]);
  });
});

describe('Noodle Observatory', () => {
  it('keeps the four differently routed pantry shafts separate', () => {
    const { g, levels } = realLevels('noodle-observatory');
    const out = mergeStates(g, levels);
    for (const n of [7, 8, 9, 10]) expect(out.find((l) => l.group.scenes.includes(n))?.group.scenes).toEqual([n]);
  });
});

describe('Maximus', () => {
  it('gives every ocean planet its own Level Map: the strips they show match, the whole maps do not', { timeout: 30_000 }, () => {
    const { g, levels } = realLevels('maximus');
    const out = mergeStates(g, levels);
    // Kelpie, Coralline, Tidewater, Riptide, Kelp Deep, Seafoam and Undertow
    for (const n of [22, 48, 49, 51, 52, 57, 65]) expect(out.find((l) => l.group.scenes.includes(n))?.group.scenes).toEqual([n]);
  });
});
