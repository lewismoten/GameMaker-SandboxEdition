// Real-engine trap confirmation, inventory separation, and route-search stopping.
import { expect, it, vi } from 'vitest';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { BACKBL, parseBlocks, serializeBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { parseMap, serializeMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { playFindings } from './checks/playChecks';
import * as escape from './escape';
import { explore, type Exploration } from './explore';
import * as exploreFindings from './exploreFindings';
import { runChecks } from './report';
import { SceneSim, startCharInfo } from './sim';
import { stuckAreas } from './stuck';
import { testGame } from './testGame';
import { pathTo, replayPath } from './walk/replayPath';

it('confirms all thirteen traps and reports incomplete coverage if the deadline interrupts the last', async () => {
  const width = 85;
  const rows = Array.from({ length: 12 }, (_, y) => (y === 0 || y === 11 ? '#'.repeat(width) : '#' + '.'.repeat(width - 2) + '#'));
  rows[3] = '#E.S' + '.'.repeat(width - 5) + '#';
  for (let y = 4; y <= 10; y++) rows[y] = Array.from({ length: width }, (_, x) => (x >= 6 && x < 84 && (x - 6) % 6 < 2 ? '.' : '#')).join('');
  const t = testGame(rows);
  const chr = parseCharacter(t.get('test.chr')!);
  // Reversible jumps cross the pits; none can climb back out of their deep floors.
  chr.sequences[7].key = 72 << 8;
  chr.sequences[7].norepeat = 1;
  for (const s of chr.sequences) for (const f of s.frames) if (f.pic2 < 50) f.pic1 = 50;
  for (const f of chr.sequences[7].frames.slice(0, 4)) Object.assign(f, { x: 10, y: -12, pic1: 50, pic2: 0, pause: 1 });
  chr.sequences[8] = structuredClone(chr.sequences[7]);
  chr.sequences[8].key = 73 << 8;
  for (const f of chr.sequences[8].frames.slice(0, 4)) f.x = -10;
  t.files.set('test.chr', serializeCharacter(chr));
  const map = parseMap(t.get('test.map')!).blocks;
  const bg = parseBlocks(t.get('test.bbl')!, BACKBL);
  const entry = { start: { x: 3, y: 3 }, ci: startCharInfo(), clock: 1 };
  const findings = (ex: Exploration) =>
    playFindings({ scene: 2, name: 'Test', from: { scene: -1, link: -1 }, ex, stuck: stuckAreas(ex, map, bg), hpIn: entry.ci.hitpts, entry }, undefined);

  const ex = await explore(t.game, 2, t, entry, { budgetMs: Infinity, maxNodes: 10_000, now: () => 0 });
  const candidates = stuckAreas(ex, map, bg, true);
  expect(candidates).toHaveLength(13);
  expect(candidates.every((a) => ex.places[a.entry].escapeProbe === 'trapped')).toBe(true);
  expect(ex.complete).toBe(true);
  const completeFindings = findings(ex);
  expect(completeFindings.filter((f) => f.check === 'stuck')).toHaveLength(13);
  expect(completeFindings.filter((f) => f.check === 'coverage')).toHaveLength(0);

  // One simulated tick per millisecond: stop just before the final probe can finish.
  const budgetMs = ex.ticks - 1;
  const tick = vi.spyOn(SceneSim.prototype, 'tick');
  try {
    const partial = await explore(t.game, 2, t, entry, { budgetMs, maxNodes: 10_000, now: () => tick.mock.calls.length });
    expect(partial.ticks).toBe(budgetMs);
    expect(partial.ms).toBe(budgetMs);
    expect(partial.complete).toBe(false);
    expect(partial.places.every((p) => p.done)).toBe(true);
    expect(stuckAreas(partial, map, bg, true)).toHaveLength(13);
    expect(partial.places[candidates[12].entry].escapeProbe).toBeUndefined();
    const partialFindings = findings(partial);
    expect(partialFindings.filter((f) => f.check === 'stuck')).toHaveLength(12);
    expect(partialFindings.filter((f) => f.check === 'coverage')).toHaveLength(1);
  } finally {
    tick.mockRestore();
  }
}, 60_000);

it('keeps an empty-handed trap warning when a later candidate escapes from the same cell with a pickup', async () => {
  const rows = Array.from({ length: 23 }, (_, y) => (y >= 1 && y <= 5 ? '#' + '.'.repeat(60) + '#' : '#'.repeat(62)));
  rows[5] = '#E.Sc' + '.'.repeat(56) + '#';
  const t = testGame(rows);
  const map = parseMap(t.get('test.map')!);
  for (let x = 6; x <= 54; x += 6) for (let y = 6; y <= 21; y++) for (const dx of [0, 1]) map.blocks[y * 100 + x + dx] = 0;
  for (let y = 7; y <= 21; y++) for (const x of [44, 45]) map.blocks[y * 100 + x] = 0;
  map.blocks[744] = 1;
  map.blocks[845] = 4;
  t.files.set('test.map', serializeMap(map));
  t.game.scenes[2].links[1] = { toScene: 1, from: { x: 45, y: 7 }, to: { x: 0, y: 0 } };
  t.files.set('test.gam', serializeGame(t.game));
  const bg = parseBlocks(t.get('test.bbl')!, BACKBL);
  Object.assign(bg[2], { obj: 1, effect: 3, eamt: 1 });
  Object.assign(bg[4], { solid: 15, effect: 3, eamt: -1, touchBl: 0 });
  t.files.set('test.bbl', serializeBlocks(bg));
  const chr = parseCharacter(t.get('test.chr')!);
  chr.meter[3] = 1;
  for (const s of chr.sequences) for (const f of s.frames) if (f.pic2 < 50) f.pic1 = 50;
  for (const [seq, scan, x, y, norepeat] of [
    [7, 72, 0, -32, 0],
    [8, 73, -20, -12, 1],
    [9, 74, 10, -12, 1],
  ]) {
    Object.assign(chr.sequences[seq], { key: scan << 8, norepeat });
    for (const f of chr.sequences[seq].frames.slice(0, 4)) Object.assign(f, { x, y, pic1: 50, pic2: 0, pause: 1 });
  }
  chr.sequences[3].key = 32 << 8;
  Object.assign(chr.sequences[3].frames[0], { x: 0, y: 0, pic1: 50, pic2: 0, pause: 1 });
  t.files.set('test.chr', serializeCharacter(chr));
  const files = new GameFiles();
  for (const [name, bytes] of t.files) files.set(name, bytes);

  const probes: { cell: number; counter: number; escaped: boolean | undefined }[] = [];
  const frees = escape.frees;
  const probe = vi.spyOn(escape, 'frees').mockImplementation(async (sim, ...args) => {
    const result = { cell: sim.w.chr.y[0] * 100 + sim.w.chr.x[0], counter: sim.w.ci.meter[3], escaped: await frees(sim, ...args) };
    probes.push(result);
    return result.escaped;
  });
  try {
    const report = await runChecks(files, { scene: 2, budgetMs: Infinity, maxNodes: 10_000 });
    const empty = probes.findIndex((p) => p.cell === 2144 && p.counter === 1 && p.escaped === false);
    const loaded = probes.findIndex((p) => p.cell === 2144 && p.counter === 2 && p.escaped === true);
    expect(empty).toBeGreaterThanOrEqual(0);
    expect(loaded).toBeGreaterThan(12);
    expect(loaded).toBeGreaterThan(empty);
    expect(report.findings.filter((f) => f.check === 'stuck' && f.where.cells?.includes(2145))).toHaveLength(1);
    expect(report.findings.filter((f) => f.check === 'coverage')).toHaveLength(0);
  } finally {
    probe.mockRestore();
  }
}, 120_000);

function spentPit(refill: boolean): GameFiles {
  const rows = Array.from({ length: 23 }, (_, y) => (y >= 1 && y <= 5 ? '#' + '.'.repeat(60) + '#' : '#'.repeat(62)));
  rows[5] = '#E.S.' + '.'.repeat(56) + '#';
  const t = testGame(rows);
  const map = parseMap(t.get('test.map')!);
  for (let y = 6; y <= 21; y++) for (const x of [42, 43]) map.blocks[y * 100 + x] = 0;
  for (let y = 7; y <= 21; y++) for (const x of [44, 45]) map.blocks[y * 100 + x] = 0;
  map.blocks[744] = 1;
  // the gate out wants two, a block on the pit floor spends one, and a lid stops a hop back up
  map.blocks[845] = 4;
  map.blocks[2142] = 5;
  map.blocks[642] = 6;
  map.blocks[643] = 6;
  if (refill) map.blocks[2042] = 7;
  t.files.set('test.map', serializeMap(map));
  t.game.scenes[2].links[1] = { toScene: 1, from: { x: 45, y: 7 }, to: { x: 0, y: 0 } };
  t.files.set('test.gam', serializeGame(t.game));
  const bg = parseBlocks(t.get('test.bbl')!, BACKBL);
  Object.assign(bg[4], { solid: 15, effect: 3, eamt: -1, touchBl: 0 });
  Object.assign(bg[5], { grav: 4, effect: 3, eamt: -1, touchBl: 0 });
  Object.assign(bg[6], { grav: 4, solid: 4, touchBl: 6 });
  if (refill) Object.assign(bg[7], { grav: 4, effect: 3, eamt: 2, touchBl: 0 });
  t.files.set('test.bbl', serializeBlocks(bg));
  const chr = parseCharacter(t.get('test.chr')!);
  chr.meter[3] = 2;
  for (const s of chr.sequences) for (const f of s.frames) if (f.pic2 < 50) f.pic1 = 50;
  for (const [seq, scan, x, y, norepeat] of [
    [7, 72, 0, -32, 0],
    [8, 73, -20, -12, 1],
    [9, 74, 10, -12, 1],
  ]) {
    Object.assign(chr.sequences[seq], { key: scan << 8, norepeat });
    for (const f of chr.sequences[seq].frames.slice(0, 4)) Object.assign(f, { x, y, pic1: 50, pic2: 0, pause: 1 });
  }
  chr.sequences[3].key = 32 << 8;
  Object.assign(chr.sequences[3].frames[0], { x: 0, y: 0, pic1: 50, pic2: 0, pause: 1 });
  t.files.set('test.chr', serializeCharacter(chr));
  const files = new GameFiles();
  for (const [name, bytes] of t.files) files.set(name, bytes);
  return files;
}

it.each([
  { refill: false, warnings: 1 },
  { refill: true, warnings: 0 },
])(
  'reports $warnings stuck findings for the spent pit with refill=$refill',
  async ({ refill, warnings }) => {
    const probes: { counter: number; escaped: boolean | undefined }[] = [];
    const frees = escape.frees;
    const probe = vi.spyOn(escape, 'frees').mockImplementation(async (sim, ...args) => {
      const result = { counter: sim.w.ci.meter[3], escaped: await frees(sim, ...args) };
      probes.push(result);
      return result.escaped;
    });
    try {
      const report = await runChecks(spentPit(refill), { scene: 2, budgetMs: Infinity, maxNodes: 10_000 });
      expect(report.runs[0].complete).toBe(true);
      const stuck = report.findings.filter((f) => f.check === 'stuck');
      expect(stuck).toHaveLength(warnings);
      if (!refill) {
        expect(stuck[0].where.cells).toContain(2145);
        expect(probes).toContainEqual({ counter: 1, escaped: false });
        expect(probes).toContainEqual({ counter: 2, escaped: true });
      } else {
        expect(probes).toContainEqual({ counter: 3, escaped: true });
      }
      expect(report.findings.filter((f) => f.check === 'coverage')).toHaveLength(0);
    } finally {
      probe.mockRestore();
    }
  },
  120_000,
);

it('returns a replayable goal route without confirming traps after reaching the requested place', async () => {
  const width = 94;
  const rows = Array.from({ length: 12 }, (_, y) => (y === 0 || y === 11 ? '#'.repeat(width) : '#' + '.'.repeat(width - 2) + '#'));
  rows[3] = '#E.S' + '.'.repeat(width - 5) + '#';
  for (let y = 4; y <= 10; y++) rows[y] = Array.from({ length: width }, (_, x) => (x >= 6 && x < 90 && (x - 6) % 6 < 2 ? '.' : '#')).join('');
  const t = testGame(rows);
  const chr = parseCharacter(t.get('test.chr')!);
  chr.sequences[7].key = 72 << 8;
  chr.sequences[7].norepeat = 1;
  for (const s of chr.sequences) for (const f of s.frames) if (f.pic2 < 50) f.pic1 = 50;
  for (const f of chr.sequences[7].frames.slice(0, 4)) Object.assign(f, { x: 10, y: -12, pic1: 50, pic2: 0, pause: 1 });
  chr.sequences[8] = structuredClone(chr.sequences[7]);
  chr.sequences[8].key = 73 << 8;
  for (const f of chr.sequences[8].frames.slice(0, 4)) f.x = -10;
  t.files.set('test.chr', serializeCharacter(chr));
  const entry = { start: { x: 3, y: 3 }, ci: startCharInfo(), clock: 1 };
  let ticksAtGoal = -1;
  const tick = vi.spyOn(SceneSim.prototype, 'tick');
  const confirm = vi.spyOn(exploreFindings, 'confirmStuck');
  let ex: Exploration;
  try {
    ex = await explore(t.game, 2, t, entry, {
      goal: [1006],
      budgetMs: Infinity,
      now: () => 0,
      stopWhen: (w) => {
        if (w.chr.x[0] !== 89 || w.chr.y[0] !== 3) return false;
        ticksAtGoal = tick.mock.calls.length;
        return true;
      },
    });
    expect(ex.reached).toBeDefined();
    expect(ex.complete).toBe(false);
    const candidates = stuckAreas(ex, parseMap(t.get('test.map')!).blocks, parseBlocks(t.get('test.bbl')!, BACKBL), true);
    // the pits it fell into before the stop (the route-distance order reaches it before pit 84)
    expect(candidates).toHaveLength(13);
    expect(confirm).not.toHaveBeenCalled();
    expect(ex.ticks).toBe(ticksAtGoal);
  } finally {
    tick.mockRestore();
    confirm.mockRestore();
  }
  const replay = await replayPath(t.game, t, 2, entry, ex.moves, pathTo(ex, ex.places[ex.reached!].via!));
  expect(replay?.link).toBe(-1);
  expect(replay!.world.chr.x[0]).toBe(89);
  expect(replay!.world.chr.y[0]).toBe(3);
}, 60_000);
