// Softlocks from an exploration: resting places the hero can reach but never leave the scene
// from (no exit, no link back), grouped into areas with the likeliest reason: a pit, a drop
// that only goes one way, or a lock whose key the hero can no longer get. A place is only
// called stuck when every place it leads to was tried, so a run cut short by its time budget
// doesn't report false alarms, a place the hero only dies from is a death, not a softlock, and
// one the explorer found a way out of with held keys (exploreFindings.ts confirmStuck) is no trap.
import { BACKBL, type Block } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { MLEN } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import type { Exploration } from './exploreTypes';
import { stuckGraph } from './stuckGraph';

type StuckReason = 'pit' | 'drop' | 'lock' | 'unknown';

export interface StuckArea {
  /** Exploration place indices in this component, keeping different carried states separate. */
  members: number[];
  /** Map cells of the places in the area. */
  cells: number[];
  /** The place the hero first arrives in it at. */
  entry: number;
  reason: StuckReason;
  /** Where the way in was (the edge of the drop, the lock's cell). */
  at?: number;
}

/** Lock blocks: a touch they refuse while a counter is short, standing in the way (solid). */
function lockBlocks(bg: Block[]): Set<number> {
  const out = new Set<number>();
  for (let n = 0; n < BACKBL; n++) {
    const b = bg[n];
    if (b && b.solid && (b.effect >= 20 || b.effect === 3) && b.eamt < 0) out.add(n);
  }
  return out;
}

/**
 * The stuck areas of an exploration. `map` is the scene's map as loaded and `bg` its blocks,
 * to spot locks beside an area. Set `includeUntested` to inspect candidate areas before confirmation finishes.
 */
export function stuckAreas(ex: Pick<Exploration, 'places'>, map: Uint8Array, bg: Block[], includeUntested = false): StuckArea[] {
  if (!ex.places.some((p) => p.exits.length)) return [];
  const { back, candidate } = stuckGraph(ex);
  const n = ex.places.length;
  const stuck = ex.places.map((p, i) => candidate[i] && (includeUntested ? p.escapeProbe !== 'freed' : p.escapeProbe === 'trapped'));
  const locks = lockBlocks(bg);
  // areas: stuck places joined by their moves
  const seen = new Uint8Array(n);
  const out: StuckArea[] = [];
  for (let i = 0; i < n; i++) {
    if (!stuck[i] || seen[i]) continue;
    const members: number[] = [];
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      members.push(p);
      for (const t of [...ex.places[p].out, ...back[p]]) if (stuck[t] && !seen[t]) ((seen[t] = 1), stack.push(t));
    }
    // the way in: the earliest member reached from a place that isn't stuck
    const entry = members.reduce((a, b) => (ex.places[b].tick < ex.places[a].tick ? b : a));
    const cells = [...new Set(members.map((m) => ex.places[m].cell))];
    let reason: StuckReason = 'unknown';
    let at: number | undefined;
    const lockCell = cells
      .flatMap((c) => [c - 1, c + 1, c - MLEN, c + MLEN, c - MLEN - 1, c - MLEN + 1])
      .find((c) => c >= 0 && c < map.length && locks.has(map[c]));
    const parent = ex.places[entry].via?.parent;
    if (ex.places[entry].dropIn) {
      reason = 'drop';
      at = parent !== undefined ? ex.places[parent].cell : undefined;
    } else if (lockCell !== undefined) {
      reason = 'lock';
      at = lockCell;
    } else if (cells.length <= 6) reason = 'pit';
    out.push({ members, cells, entry, reason, at });
  }
  return out;
}
