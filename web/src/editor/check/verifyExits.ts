// Keeps only the exits a scene's exploration found that play again exactly: each path is
// replayed from the entry with every monster moving (walk/replayPath.ts), and the link, hit
// points, timing and carried state reported are the replay's own. The ordinary search holds
// distant monsters still (explore.ts), so a path can take a link there that real play misses.
// A link whose paths all miss is looked for again with every monster moving.
import type { Game } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { explore, type Entry, type Exploration, type ExitReach, type ExploreOptions } from './explore';
import type { FileSource } from './sim';
import { pathTo, replayPath } from './walk/replayPath';

// Shared by all missed links. Short checks get at most their own budget again.
const MIN_EXACT_MS = 5_000;

/** An exit as exact replay plays it, or undefined when replay takes no link or another one. */
async function replayed(
  game: Game,
  files: FileSource,
  scene: number,
  entry: Entry,
  ex: Exploration,
  e: ExitReach,
  played: { ticks: number },
): Promise<ExitReach | undefined> {
  const path = e.path ?? pathTo(ex, e.via);
  const r = await replayPath(game, files, scene, entry, ex.moves, path);
  played.ticks += r?.ticks ?? path.reduce((n, v) => n + v.ticks, 0);
  if (!r || r.link !== e.link) return undefined;
  return { ...e, tick: r.ticks, hp: r.ci.hitpts, ci: r.ci, clock: r.clock, world: r.world, path };
}

/**
 * The exploration with exits and poor exits that replay exactly. `search` is the options the
 * exploration used. The exact search gets the time left or a minimum slice if that is longer.
 * Undefined when `search.progress` cancels the exact search.
 */
export async function verifyExits(
  game: Game,
  files: FileSource,
  scene: number,
  entry: Entry,
  ex: Exploration,
  search: ExploreOptions,
  budgetMs: number,
  now: () => number = search.now ?? (() => performance.now()),
): Promise<Exploration | undefined> {
  const t0 = now();
  const played = { ticks: 0 };
  const exits: ExitReach[] = [];
  const missed = new Set<number>();
  for (const e of ex.exits) {
    const ok = await replayed(game, files, scene, entry, ex, e, played);
    if (ok) exits.push(ok);
    else missed.add(e.link);
  }
  for (const e of exits) missed.delete(e.link);
  const deadline = Math.max(t0 + budgetMs - ex.ms, now() + Math.min(budgetMs, MIN_EXACT_MS));
  let exactComplete = false;
  // each exact search stops at the first missed link it takes; again while others are missing
  for (let left = deadline - now(); missed.size && !search.exact && left > 0; left = deadline - now()) {
    let canceled = false;
    const again = await explore(game, scene, files, entry, {
      ...search,
      exact: true,
      budgetMs: left,
      stopAt: (link) => missed.has(link),
      progress: (n, q, live) => {
        if (search.progress?.(n, q, live)) canceled = true;
        return canceled;
      },
    });
    if (canceled) return undefined;
    exactComplete = again.complete;
    played.ticks += again.ticks;
    const before = missed.size;
    // earliest first: the first that replays stands for its link
    for (const e of [...again.exits].sort((a, b) => a.tick - b.tick)) {
      if (!missed.has(e.link)) continue;
      const ok = await replayed(game, files, scene, entry, again, e, played);
      if (!ok) continue;
      exits.push(ok);
      missed.delete(e.link);
    }
    if (missed.size === before) break;
  }
  // the least-carrying way to each link, where it replays; else the verified ordinary way
  const poorExits: ExitReach[] = [];
  for (const e of ex.poorExits) {
    const ok = await replayed(game, files, scene, entry, ex, e, played);
    const use = ok ?? exits.find((x) => x.link === e.link);
    if (use) poorExits.push(use);
  }
  for (const e of exits) if (!poorExits.some((p) => p.link === e.link)) poorExits.push(e);
  const complete = ex.complete && (missed.size === 0 || exactComplete);
  return { ...ex, exits, poorExits, complete, ticks: ex.ticks + played.ticks, ms: ex.ms + (now() - t0) };
}
