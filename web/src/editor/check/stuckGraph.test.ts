// Exercise trap confirmation on directed graphs with known probe outcomes.
import { expect, it, vi } from 'vitest';
import * as escape from './escape';
import { confirmStuck } from './exploreFindings';
import type { Place } from './exploreTypes';
import { SceneSim } from './sim';
import { stuckAreas } from './stuck';
import { testGame } from './testGame';

async function confirmGraph(edges: number[][], probeResult: (probe: number) => boolean | undefined) {
  const t = testGame(['#####', '#S.E#', '#####']);
  const sim = new SceneSim(t.game, 2, t, { x: 1, y: 1 });
  let reads = 0;
  const places: Place[] = edges.map((out, cell) => ({
    cell,
    waits: false,
    done: true,
    tick: 0,
    hp: 100,
    worth: 0,
    exits: cell === 0 ? [0] : [],
    get out() {
      reads++;
      return out;
    },
  }));
  // Build the discovery paths separately so the counter measures confirmation alone.
  const queue = [0];
  for (let i = 0; i < queue.length; i++) {
    const parent = queue[i];
    for (const cell of edges[parent]) {
      if (cell === 0 || places[cell].via) continue;
      places[cell].via = { parent, move: 0, ticks: 1 };
      places[cell].tick = places[parent].tick + 1;
      queue.push(cell);
    }
  }
  let probes = 0;
  const probe = vi.spyOn(escape, 'frees').mockImplementation(async () => probeResult(++probes));
  try {
    await confirmStuck({ places, moves: [{ name: 'wait', steps: [{ keys: [32], until: 'ticks', max: 1 }] }] }, sim, sim.snapshot(), () => false);
    return { places, probes, reads };
  } finally {
    probe.mockRestore();
  }
}

it.each([100, 800])('confirms %i independent traps with a linear number of adjacency reads', async (n) => {
  // A bidirectional tree leads back to exit 0. Each nonroot node also leads into one trap.
  const edges: number[][] = Array.from({ length: 2 * n + 1 }, () => []);
  for (let i = 1; i <= n; i++) {
    const parent = Math.floor((i - 1) / 2);
    edges[parent].push(i);
    edges[i].push(parent, n + i);
  }
  const { places, probes, reads } = await confirmGraph(edges, () => false);
  expect(probes).toBe(n);
  expect(places.slice(n + 1).every((p) => p.escapeProbe === 'trapped')).toBe(true);
  expect(reads).toBeLessThan(4 * places.length);
});

it('keeps both remaining traps when a successful probe splits their area', async () => {
  // Place 1 fans out to three disjoint cycles. Escaping any cycle also frees the fork.
  const { places, probes } = await confirmGraph([[1], [2, 4, 6], [3], [2], [5], [4], [7], [6]], (probe) => probe === 1);
  expect(probes).toBe(3);
  expect(places[1].escapeProbe).toBe('freed');
  const areas = stuckAreas({ places }, new Uint8Array(), []);
  expect(areas).toHaveLength(2);
  for (const first of [2, 4, 6]) {
    const area = areas.find((a) => a.members.includes(first));
    if (area) expect(area.members).toEqual([first, first + 1]);
    expect(places.slice(first, first + 2).map((p) => p.escapeProbe)).toEqual(area ? ['trapped', 'trapped'] : ['freed', 'freed']);
  }
});

it('reports only the tested cycle when the upstream probe is interrupted', async () => {
  const { places, probes } = await confirmGraph([[1], [2], [3], [2]], (probe) => (probe === 1 ? false : undefined));
  expect(probes).toBe(2);
  expect(places[1].escapeProbe).toBeUndefined();
  expect(stuckAreas({ places }, new Uint8Array(), []).map((a) => a.members)).toEqual([[2, 3]]);
});
