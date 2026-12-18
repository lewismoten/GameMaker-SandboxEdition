// Directed reachability among the explorer's resting places, including their carried supplies.
import type { Exploration, Place } from './exploreTypes';

function reverseMoves(places: Place[]): number[][] {
  const back: number[][] = places.map(() => []);
  places.forEach((p, i) => p.out.forEach((t) => back[t].push(i)));
  return back;
}

/** Places that lead to a way out of the scene (an exit or any link). */
export function canLeave(ex: Pick<Exploration, 'places'>, back = reverseMoves(ex.places)): Uint8Array {
  const ok = new Uint8Array(ex.places.length);
  const q: number[] = [];
  ex.places.forEach((p, i) => {
    if (p.exits.length) {
      ok[i] = 1;
      q.push(i);
    }
  });
  while (q.length) for (const pr of back[q.pop()!]) if (!ok[pr]) ((ok[pr] = 1), q.push(pr));
  return ok;
}

export function stuckGraph(ex: Pick<Exploration, 'places'>) {
  const back = reverseMoves(ex.places);
  const ok = canLeave(ex, back);
  // A place leading to an unfinished search may still have a way out.
  const unknown = new Uint8Array(ex.places.length);
  const q: number[] = [];
  ex.places.forEach((p, i) => {
    if (!p.done && !ok[i]) {
      unknown[i] = 1;
      q.push(i);
    }
  });
  while (q.length) for (const pr of back[q.pop()!]) if (!unknown[pr] && !ok[pr]) ((unknown[pr] = 1), q.push(pr));
  const candidate = ex.places.map((p, i) => !ok[i] && !unknown[i] && !p.doomed);
  return { back, ok, candidate };
}

/** Kosaraju's two passes, taking reverse edges first so sinks come before their predecessors. */
export function* probeComponents(places: Place[], back: number[][], candidate: boolean[]): Generator<number[]> {
  const seen = new Uint8Array(places.length);
  const finished: number[] = [];
  for (let i = places.length - 1; i >= 0; i--) {
    if (!candidate[i] || seen[i]) continue;
    seen[i] = 1;
    const stack = [{ place: i, next: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.next === back[top.place].length) {
        finished.push(top.place);
        stack.pop();
      } else {
        const p = back[top.place][top.next++];
        if (candidate[p] && !seen[p]) {
          seen[p] = 1;
          stack.push({ place: p, next: 0 });
        }
      }
    }
  }

  seen.fill(0);
  while (finished.length) {
    const first = finished.pop()!;
    if (seen[first] || places[first].escapeProbe) continue;
    const members = [first];
    seen[first] = 1;
    for (let i = 0; i < members.length; i++) {
      for (const p of places[members[i]].out) {
        if (candidate[p] && !seen[p] && !places[p].escapeProbe) {
          seen[p] = 1;
          members.push(p);
        }
      }
    }
    yield members;
  }
}
