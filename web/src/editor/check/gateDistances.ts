// Goal distances that respect counter gates: a locked door the hero cannot open yet sends the
// search to the blocks that raise its counter (the key side) instead of the door.
import type { CharInfo, World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import { MLEN, MWID } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { goalDistances } from './goalDistances';
import { terrainStates } from './terrainStates';

const FAR = 0xffff;

/** Wrapped neighbors of a cell. */
function around(cell: number): number[] {
  const x = cell % MLEN;
  const y = Math.floor(cell / MLEN);
  return [y * MLEN + ((x + MLEN - 1) % MLEN), y * MLEN + ((x + 1) % MLEN), ((y + MWID - 1) % MWID) * MLEN + x, ((y + 1) % MWID) * MLEN + x];
}

/** Distances from seeded cells (each with its own starting distance) through cells not blocked. */
function flood(blocked: Uint8Array, seeds: Iterable<[number, number]>): Uint16Array {
  const out = new Uint16Array(MLEN * MWID).fill(FAR);
  const buckets: number[][] = [];
  for (const [cell, d] of seeds) {
    if (d >= FAR || d >= out[cell]) continue;
    out[cell] = d;
    (buckets[d] ??= []).push(cell);
  }
  for (let d = 0; d < buckets.length; d++) {
    const bucket = buckets[d];
    if (!bucket) continue;
    for (const cell of bucket) {
      if (out[cell] !== d) continue;
      for (const next of around(cell)) {
        if (blocked[next] || out[next] <= d + 1) continue;
        out[next] = d + 1;
        (buckets[d + 1] ??= []).push(next);
      }
    }
  }
  return out;
}

/**
 * Returns the goal distance field for the hero's counters. A gate cell (a wall that opens on a
 * touch only while its counter is high enough) counts as a wall until the counter can pay for it;
 * a cell that then has no way to the goal ranks by the way through a key (a block that raises the
 * counter) and on to the goal. Cells no key explains keep the optimistic distance of goalDistances.
 */
export function gateDistances(w: World, goals: readonly number[]): (ci: CharInfo) => Uint16Array {
  const open = goalDistances(w, goals);
  const bg = w.bg;
  const { passable } = terrainStates(bg);
  const isGate = (n: number) => {
    const b = bg[n];
    return (b.effect >= 20 || b.effect === 3) && b.eamt < 0 && b.solid === 15 && !b.obj;
  };
  /** gate cells, by the counter they read and what it must be (one over the amount taken) */
  const gates: { cell: number; effect: number; need: number }[] = [];
  const keys = new Map<number, number[]>();
  const walls = new Uint8Array(MLEN * MWID);
  for (let cell = 0; cell < walls.length; cell++) {
    const n = w.blkmap[w.map[cell]];
    const b = bg[n];
    // (a cell showing no background block is a wall, as goalDistances has it)
    if (!b || !passable[n]) walls[cell] = 1;
    else if (isGate(n)) gates.push({ cell, effect: b.effect, need: -b.eamt + 1 });
    if (b && (b.effect >= 20 || b.effect === 3) && b.eamt > 0) (keys.get(b.effect) ?? keys.set(b.effect, []).get(b.effect)!).push(cell);
  }
  if (!gates.length) return () => open;
  const fields = new Map<string, Uint16Array>();
  // what each counter must reach to open its gates, so a field is found once per set of shut gates
  const needs = new Map<number, number[]>();
  for (const g of gates) needs.set(g.effect, [...new Set([...(needs.get(g.effect) ?? []), g.need])]);
  return (ci) => {
    let id = '';
    for (const [e, ns] of needs) id += `${e}:${ns.filter((n) => ci.meter[e] >= n).length},`;
    let field = fields.get(id);
    if (field) return field;
    const shut = gates.filter((g) => ci.meter[g.effect] < g.need);
    const blocked = walls.slice();
    for (const g of shut) blocked[g.cell] = 1;
    const direct = flood(
      blocked,
      goals.map((c) => [c, 0]),
    );
    // the key side: walk to a key for a shut gate, then on to the goal with that gate open
    const seeds: [number, number][] = [];
    for (const e of new Set(shut.map((g) => g.effect))) for (const k of keys.get(e) ?? []) seeds.push([k, open[k]]);
    const viaKey = flood(blocked, seeds);
    field = Uint16Array.from(open, (d, cell) => {
      const best = Math.min(direct[cell], viaKey[cell]);
      return best < FAR ? best : d;
    });
    fields.set(id, field);
    return field;
  };
}
