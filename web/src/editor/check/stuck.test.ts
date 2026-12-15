// Real-engine trap confirmation and coverage reporting with thirteen independent pits.
import { expect, it, vi } from 'vitest';
import { BACKBL, parseBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { parseMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { playFindings } from './checks/playChecks';
import { explore, type Exploration } from './explore';
import { SceneSim, startCharInfo } from './sim';
import { stuckAreas } from './stuck';
import { testGame } from './testGame';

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
