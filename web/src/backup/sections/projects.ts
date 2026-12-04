// My games: your own projects (every file, and the companion with its to-do list), with what
// the browser remembers about each (the game it was copied from, when it was last used, its
// folded file lists, its Play Level pick, hidden next steps), and the walkthroughs kept for
// look-only CD games (by catalog id). Imported games are never taken.
// Merge adds the file's games; one whose id is here already and differs is kept as a second
// game, replaces this one, or is skipped, as chosen.
import { same } from '../codec';
import { PROJECT_HIDDEN_PREFIX, PROJECT_MAPS, WALK_KEPT_PREFIX } from '../inventory';
import type { World } from '../world';
import { describeKeys, isRecord, json, need, plural, stringMap, type MergeContext, type Section } from './types';

interface ProjectRow {
  id: string;
  name: string;
  [k: string]: unknown;
}

export interface ProjectsPayload {
  projects: Record<string, ProjectRow>;
  /** Each PROJECT_MAPS key's entries for these projects. */
  maps: Record<string, Record<string, unknown>>;
  /** Project ids -> their gm-next-hidden-<id> value. */
  hidden: Record<string, string>;
  /** Catalog ids -> their gm-walk-kept-<id> value (a look-only CD game's kept walkthrough and plays). */
  kept: Record<string, string>;
}

/** Project ids marked imported (editor/shell/homeOrigin.ts SOURCE_KEY). */
export function importedIds(w: World): Set<string> {
  const map = json<Record<string, string>>(w.local['gm-project-source']);
  return new Set(isRecord(map) ? Object.keys(map).filter((k) => map[k] === 'imported') : []);
}

/** Your own projects' ids (every project not imported). */
const ownIds = (w: World): string[] => Object.keys(w.stores.projects).filter((id) => !importedIds(w).has(id));

const mapOf = (w: World, key: string): Record<string, unknown> => {
  const m = json<unknown>(w.local[key]);
  return isRecord(m) ? m : {};
};

export const projects: Section<ProjectsPayload> = {
  id: 'projects',
  title: 'My games',
  short: 'My games',
  description:
    'Games you made or copied, with every file, their to-do lists and editor notes, and walkthroughs made for CD games. Imported games and games in Recently deleted stay out.',
  unit: ['game', 'games'],
  extract(w) {
    const ids = ownIds(w);
    const p: ProjectsPayload = { projects: {}, maps: {}, hidden: {}, kept: {} };
    for (const id of ids) p.projects[id] = w.stores.projects[id] as ProjectRow;
    for (const key of PROJECT_MAPS) {
      const m = mapOf(w, key);
      const mine = Object.fromEntries(ids.filter((id) => id in m).map((id) => [id, m[id]]));
      if (Object.keys(mine).length) p.maps[key] = mine;
    }
    for (const id of ids) if (w.local[PROJECT_HIDDEN_PREFIX + id] !== undefined) p.hidden[id] = w.local[PROJECT_HIDDEN_PREFIX + id];
    for (const [key, v] of Object.entries(w.local)) if (key.startsWith(WALK_KEPT_PREFIX)) p.kept[key.slice(WALK_KEPT_PREFIX.length)] = v;
    return p;
  },
  // a CD game's kept walkthrough counts as a game too, so a browser with only that can still back it up
  count: (p) => Object.keys(p.projects).length + Object.keys(p.kept).length,
  validate(raw) {
    need(isRecord(raw) && isRecord(raw.projects) && isRecord(raw.maps), 'games');
    for (const [id, r] of Object.entries(raw.projects)) {
      need(isRecord(r) && r.id === id && typeof r.name === 'string' && typeof r.gam === 'string' && isRecord(r.files), 'games');
      for (const f of Object.values(r.files)) need(f instanceof Uint8Array, 'games');
    }
    for (const m of Object.values(raw.maps)) need(isRecord(m), 'games');
    return {
      projects: raw.projects as Record<string, ProjectRow>,
      maps: raw.maps as ProjectsPayload['maps'],
      hidden: stringMap(raw.hidden ?? {}, 'games'),
      kept: stringMap(raw.kept ?? {}, 'games'),
    };
  },
  merge(mine, theirs, ctx) {
    // kept walkthroughs are keyed by catalog id, not project id: this browser's stay, the file adds the rest
    const next: ProjectsPayload = { projects: { ...mine.projects }, maps: {}, hidden: { ...mine.hidden }, kept: { ...theirs.kept, ...mine.kept } };
    for (const key of PROJECT_MAPS) next.maps[key] = { ...mine.maps[key] };
    const takeMeta = (from: string, to: string, overwrite: boolean) => {
      for (const key of PROJECT_MAPS) {
        const v = theirs.maps[key]?.[from];
        if (v !== undefined && (overwrite || !(to in next.maps[key]))) next.maps[key][to] = v;
      }
      if (theirs.hidden[from] !== undefined && (overwrite || !(to in next.hidden))) next.hidden[to] = theirs.hidden[from];
    };
    for (const [id, r] of Object.entries(theirs.projects)) {
      const here = ctx.world.stores.projects[id];
      if (!here) {
        next.projects[id] = r;
        takeMeta(id, id, false);
        continue;
      }
      if (same(here, r)) {
        takeMeta(id, id, false);
        continue;
      }
      const choice = ctx.projects[id] ?? (ctx.prefer === 'theirs' ? 'replace' : ctx.prefer === 'mine' ? 'skip' : 'both');
      if (choice === 'skip') continue;
      if (choice === 'replace' && id in mine.projects) {
        next.projects[id] = r;
        takeMeta(id, id, true);
        continue;
      }
      const to = ctx.newId();
      ctx.idMap[id] = to;
      next.projects[to] = { ...r, id: to, name: `${r.name} (restored)` };
      takeMeta(id, to, true);
    }
    for (const key of PROJECT_MAPS) if (!Object.keys(next.maps[key]).length) delete next.maps[key];
    return next;
  },
  replace(theirs, ctx: MergeContext) {
    // a game of the file's whose id an imported game has here is kept beside it
    const next: ProjectsPayload = { projects: {}, maps: {}, hidden: {}, kept: { ...theirs.kept } };
    const imported = importedIds(ctx.world);
    for (const [id, r] of Object.entries(theirs.projects)) {
      const to = imported.has(id) ? (ctx.idMap[id] = ctx.newId()) : id;
      next.projects[to] = to === id ? r : { ...r, id: to };
      for (const [key, m] of Object.entries(theirs.maps)) if (m[id] !== undefined) (next.maps[key] ??= {})[to] = m[id];
      if (theirs.hidden[id] !== undefined) next.hidden[to] = theirs.hidden[id];
    }
    return next;
  },
  inject(w, mine, next) {
    for (const id of Object.keys(mine.projects)) delete w.stores.projects[id];
    Object.assign(w.stores.projects, next.projects);
    for (const key of PROJECT_MAPS) {
      const was = mapOf(w, key);
      const m = { ...was };
      for (const id of Object.keys(mine.maps[key] ?? {})) delete m[id];
      Object.assign(m, next.maps[key] ?? {});
      if (same(m, was)) continue;
      if (Object.keys(m).length) w.local[key] = JSON.stringify(m);
      else delete w.local[key];
    }
    for (const id of Object.keys(mine.hidden)) delete w.local[PROJECT_HIDDEN_PREFIX + id];
    for (const [id, v] of Object.entries(next.hidden)) w.local[PROJECT_HIDDEN_PREFIX + id] = v;
    for (const id of Object.keys(mine.kept)) delete w.local[WALK_KEPT_PREFIX + id];
    for (const [id, v] of Object.entries(next.kept)) w.local[WALK_KEPT_PREFIX + id] = v;
  },
  describe(mine, next) {
    const ids = Object.keys(next.projects);
    const added = ids.filter((id) => !(id in mine.projects));
    const changed = ids.filter((id) => id in mine.projects && !same(mine.projects[id], next.projects[id]));
    const removed = Object.keys(mine.projects).filter((id) => !(id in next.projects));
    /** "2 games: “A”, “B”" (the first three named, then how many more). */
    const named = (list: string[], from: Record<string, ProjectRow>) => {
      const names = list.slice(0, 3).map((id) => `“${from[id]?.name ?? id}”`);
      if (list.length > 3) names.push(`${list.length - 3} more`);
      return `${plural(list.length, this.unit)}: ${names.join(', ')}`;
    };
    const out: string[] = [];
    if (added.length) out.push(`Adds ${named(added, next.projects)}`);
    if (changed.length) out.push(`Replaces ${named(changed, mine.projects)}`);
    if (removed.length) out.push(`Removes ${named(removed, mine.projects)}. ${removed.length === 1 ? 'It doesn’t' : 'They don’t'} go to Recently deleted`);
    // CD games' kept walkthroughs, so a restore that only adds or (replacing) drops them doesn't read "No change"
    out.push(...describeKeys(mine.kept, next.kept, ['CD game walkthrough', 'CD game walkthroughs']));
    return out;
  },
};
