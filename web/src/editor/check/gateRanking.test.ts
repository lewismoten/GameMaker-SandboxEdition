// Goal ranking sends the explorer to a counter gate's key before the gate it cannot open yet.
import { expect, it } from 'vitest';
import { BACKBL, parseBlocks, serializeBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { MLEN, parseMap, serializeMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { explore } from './explore';
import { gateDistances } from './gateDistances';
import { SceneSim, startCharInfo } from './sim';
import { testGame } from './testGame';
import { pathTo, replayPath } from './walk/replayPath';

/** A west hall with one key; east of the entry, a tall storeroom leads to the locked door and the exit. */
function lockedStoreroom(height: number) {
  const width = 96;
  const startX = 25,
    doorX = 63,
    exitX = 85,
    y = height - 2;
  const rows = Array.from({ length: height }, (_, r) =>
    Array.from({ length: width }, (_, x) => {
      if (!x || x === width - 1 || !r || r === height - 1) return '#';
      if (r < y - 1 && (x < startX + 3 || x >= doorX)) return '#';
      if (r === y && x === startX) return 'S';
      if (r === y && x === exitX) return 'E';
      return '.';
    }).join(''),
  );
  const t = testGame(rows);
  const bg = parseBlocks(t.get('test.bbl')!, BACKBL);
  for (const b of bg) b.grav = 0;
  // counters start one over what they show; the door's two cells each take one
  Object.assign(bg[4], { effect: 20, eamt: 2, touchBl: 0 });
  Object.assign(bg[5], { solid: 15, effect: 20, eamt: -1, touchBl: 0 });
  t.files.set('test.bbl', serializeBlocks(bg));
  const map = parseMap(t.get('test.map')!);
  map.blocks[y * MLEN + 4] = 4;
  for (let row = y - 1; row <= y; row++) map.blocks[row * MLEN + doorX] = 5;
  t.files.set('test.map', serializeMap(map));
  // a top-down hero: up and down walk as left and right do
  const chr = parseCharacter(t.get('test.chr')!);
  for (const [seq, scan, dy] of [
    [7, 72, -4],
    [8, 80, 4],
  ]) {
    const s = chr.sequences[seq];
    s.key = scan << 8;
    for (let i = 0; i < 4; i++) s.frames[i] = { ...chr.sequences[5].frames[i], x: 0, y: dy };
  }
  t.files.set('test.chr', serializeCharacter(chr));
  const ci = startCharInfo();
  ci.meter[20] = 1;
  return { t, entry: { start: { x: startX, y }, ci, clock: 1 }, goal: y * MLEN + exitX, key: y * MLEN + 4 };
}

it('fetches the key before searching the storeroom behind a locked door', { timeout: 60_000 }, async () => {
  const { t, entry, goal, key } = lockedStoreroom(30);
  const ex = await explore(t.game, 2, t, entry, { budgetMs: Infinity, maxNodes: 600, goal: [goal], stopAt: () => true });
  // the key side first: about 140 places; ranking through the door took over 1000 here
  expect(ex.first[key]).toBeGreaterThanOrEqual(0);
  expect(ex.places.length).toBeLessThan(300);
  const e = ex.exits[0];
  expect(e).toBeDefined();
  const replay = await replayPath(t.game, t, 2, entry, ex.moves, pathTo(ex, e.via));
  expect(replay?.link).toBe(0);
});

it('ranks a shut gate by the way through its key, and the door once the counter can pay', () => {
  const t = testGame(['#########', '#..S...E#', '#########']);
  const w = new SceneSim(t.game, 2, t, { x: 3, y: 1 }).w;
  Object.assign(w.bg[4], { effect: 20, eamt: 1, touchBl: 0 });
  Object.assign(w.bg[5], { solid: 15, effect: 20, eamt: -1, touchBl: 0 });
  w.map[101] = 4;
  w.map[105] = 5;
  const field = gateDistances(w, [107]);
  const ci = startCharInfo();
  ci.meter[20] = 1;
  expect(field(ci)[103]).toBe(2 + 6);
  ci.meter[20] = 2;
  expect(field(ci)[103]).toBe(4);
  // with no key on the map, the door keeps its optimistic distance
  w.map[101] = 0;
  ci.meter[20] = 1;
  expect(gateDistances(w, [107])(ci)[103]).toBe(4);
});
