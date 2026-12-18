// Confirm suspected stuck areas and identify the source of harmful or repeating touches.
import { BLEN, type Block } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { LASTMM, LASTMON, type World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import type { Exploration } from './exploreTypes';
import type { SceneSim, Snap } from './sim';
import { driveMove } from './drive';
import { frees } from './escape';
import { probeComponents, stuckGraph } from './stuckGraph';

/**
 * Replay one way into each group of mutually reachable states and try held keys there.
 * Probe downstream first: a hero who can walk to a refill shares its escape, but an
 * escape before a one-way spend says nothing about the states reached after spending.
 */
export async function confirmStuck(ex: Pick<Exploration, 'places' | 'moves'>, sim: SceneSim, start: Snap, shouldStop: () => boolean): Promise<void> {
  if (!ex.places.some((p) => p.exits.length)) return;
  const { back, ok, candidate } = stuckGraph(ex);
  if (!candidate.includes(true)) return;
  // Never accept a landing cell shared with a candidate in another inventory state.
  const trapped = new Set(ex.places.filter((_, i) => candidate[i]).map((p) => p.cell));
  const way = new Set(ex.places.flatMap((p, i) => (ok[i] && !trapped.has(p.cell) ? [p.cell] : [])));
  const keys = [...new Set(ex.moves.flatMap((m) => m.steps.flatMap((s) => s.keys)))];
  const tick = async () => {
    const t = await sim.tick();
    return t === 'dead' ? 'dead' : t ? t.link : undefined;
  };
  for (const members of probeComponents(ex.places, back, candidate)) {
    if (shouldStop()) return;
    const entry = members.reduce((a, b) => (ex.places[b].tick < ex.places[a].tick ? b : a));
    const chain: number[] = [];
    for (let p = entry; ex.places[p].via; p = ex.places[p].via!.parent) chain.push(p);
    sim.restore(start);
    for (const p of chain.reverse()) {
      const v = ex.places[p].via!;
      const replay = await driveMove(sim, ex.moves[v.move], { tick, limit: v.ticks, shouldStop });
      if (replay.ticks < v.ticks) return;
    }
    const escaped = await frees(sim, keys, way, shouldStop);
    if (escaped === undefined) return;
    if (!escaped) {
      for (const p of members) ex.places[p].escapeProbe = 'trapped';
      continue;
    }
    // Removing whole components preserves the order of every remaining probe.
    const q = [entry];
    ex.places[entry].escapeProbe = 'freed';
    while (q.length) {
      for (const p of back[q.pop()!]) {
        if (candidate[p] && ex.places[p].escapeProbe !== 'freed') {
          ex.places[p].escapeProbe = 'freed';
          q.push(p);
        }
      }
    }
  }
}

/** What the hero is touching that would do this: a block in its cells, else the monster nearest. */
export function culprit(w: World, sim: SceneSim, what: 'hurt' | 'score' | 'heal'): string | undefined {
  const fits = (b: Block | undefined) => !!b && (what === 'hurt' ? b.chHitPt < 0 : what === 'heal' ? b.chHitPt > 0 : b.scorePts > 0);
  const cells = new Int32Array(6);
  const nt = sim.touching(cells);
  for (const c of cells.subarray(0, nt)) {
    const n = w.blkmap[w.map[c]];
    if (fits(w.bg[n])) return `block ${n}`;
  }
  const p = sim.px;
  let best: string | undefined;
  let bestD = Infinity;
  for (let l = 0; l < LASTMM; l++) {
    const mm = w.mm[l];
    if (mm.monnum >= LASTMON) continue;
    const mi = w.mi[l];
    const pic = mi.curPic >= 0 && mi.curPic < 20 ? w.mon[mm.monnum]?.pic[mi.curPic]?.[0] : undefined;
    if (pic === undefined || pic >= 100 || !fits(w.mblk[pic])) continue;
    const d = Math.abs(mi.curx[0] * BLEN + mi.curx[1] - p.x) + Math.abs(mi.cury[0] * BLEN + mi.cury[1] - p.y);
    if (d < bestD && d < BLEN * 3) {
      bestD = d;
      best = `monster ${mm.monnum}`;
    }
  }
  return best;
}
