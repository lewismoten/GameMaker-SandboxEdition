// Levels that show one place in several states (Depth Perception's near and far planes, a street
// before and after) print as one Level Map (levelMaps.ts): the player knows the place, so it is
// drawn once, from its first state, cropped to everything any state shows, with every state's
// arrivals and ways out on it. Two levels are one place when what they show overlaps (at least
// half of each one) and, over all of both, at least 95% of the blocks that aren't padding
// are the same block number. When both map and block set differ, require 99%: block numbers in
// unrelated sets can coincide while small changes define a different route. A single-lap wrapped
// view may merge with another aligned single lap only when their whole maps (every row and column,
// not just the strip each lap shows) pass the same test: planets that wrap alike but differ off the
// strip (Maximus's ocean worlds) stay apart. Courses, multi-lap routes and cast rooms stay apart.
import type { Game } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { fromCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { MLEN, MWID } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { fillerBlock, markLabel, type Level } from './levelMapLayout';
import type { Rect } from './worldMapLayout';

/** The share of the blocks that must match, and of each view the two views must share. */
const SAME = 0.95;
const OVERLAP = 0.5;

type Mark = Level['marks'][number];

const area = (r: Rect) => r.w * r.h;

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Can this level share a page with another state of its place? */
const mergeable = (l: Level) => !l.course && !l.cast;

// A single lap in each layout can be aligned by map coordinates. Multi-lap routes cannot.
function alignedWrap(a: Level, b: Level): boolean {
  return (
    !!a.unrolled &&
    !!b.unrolled &&
    !a.unrolled.runs &&
    !b.unrolled.runs &&
    !a.unrolled.loops.some(Boolean) &&
    !b.unrolled.loops.some(Boolean) &&
    a.area.w === MLEN &&
    b.area.w === MLEN
  );
}

const mapX = (x: number) => ((x % MLEN) + MLEN) % MLEN;

/** A whole-map crop in the columns of one lap. A crop across its cut needs both ends of the lap. */
function onLap(r: Rect, start: number): Rect {
  const x = start + mapX(r.x - start);
  return x + r.w <= start + MLEN ? { ...r, x } : { ...r, x: start, w: MLEN };
}

/** A mark on an unrolled lap, back where it is on the map itself. */
const onMap = (m: Mark): Mark => ({ ...m, x: mapX(m.x), y: ((m.y % MWID) + MWID) % MWID });

/** Every block of a map. */
const WHOLE_MAP: Rect = { x: 0, y: 0, w: MLEN, h: MWID };

/** The blocks two levels' maps differ in, over everything both show (or `r`), and how many were compared (padding on both is left out). */
function compare(a: Level, b: Level, r: Rect = union(a.area, b.area)): { differ: number; of: number } {
  const fa = fillerBlock(a.cells);
  const fb = fillerBlock(b.cells);
  let differ = 0;
  let of = 0;
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) {
      const ca = a.cells[y * MLEN + (a.unrolled ? mapX(x) : x)];
      const cb = b.cells[y * MLEN + (b.unrolled ? mapX(x) : x)];
      if (ca === fa && cb === fb) continue;
      of++;
      if (ca !== cb) differ++;
    }
  return { differ, of };
}

/** Do two levels show the same place? */
export function samePlace(a: Level, b: Level): boolean {
  if (!mergeable(a) || !mergeable(b)) return false;
  const wrapped = alignedWrap(a, b);
  if ((a.unrolled || b.unrolled) && !wrapped) return false;
  const aligned = wrapped ? { ...b, area: { ...b.area, x: a.area.x } } : b;
  if (overlap(a.area, aligned.area) < OVERLAP * Math.max(area(a.area), area(aligned.area))) return false;
  // two wrapped laps line up on any strip they share, so only the whole maps can tell the places apart
  const { differ, of } = compare(a, aligned, wrapped ? WHOLE_MAP : undefined);
  const same = a.group.map !== b.group.map && a.group.bbl !== b.group.bbl ? 0.99 : SAME;
  return of > 0 && of - differ >= same * of;
}

/** A state's name from its scenes' descriptions: "Near" from "5. Near: Teapot Temple". */
function stateName(game: Game, l: Level): string | undefined {
  for (const n of l.group.scenes) {
    const m = /^(?:\d+[.):-]?\s*)?([A-Za-z][A-Za-z ]{0,11}):\s/.exec(game.scenes[n]?.desc ?? '');
    if (m) return m[1].trim();
  }
  return undefined;
}

/** "a", "a and b", "a, b and c". */
const andList = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Each state's name ("near", "far"), when every one has its own; else undefined. */
function stateNames(game: Game, states: Level[]): string[] | undefined {
  const names = states.map((l) => stateName(game, l)?.toLowerCase());
  return names.every(Boolean) && new Set(names).size === names.length ? (names as string[]) : undefined;
}

/** What a merged level's caption adds: its states, what differs between them, and which one is drawn. */
function statesNote(game: Game, states: Level[], names?: string[]): string {
  const palette = (l: Level) => (game.scenes[l.scene]?.files[0] ?? '').toLowerCase();
  const differs: string[] = [];
  if (new Set(states.map((l) => l.group.bbl)).size > 1) differs.push('a block set each');
  if (new Set(states.map(palette)).size > 1) differs.push('a palette each');
  const changed = Math.max(...states.slice(1).map((l) => compare(states[0], l).differ));
  if (changed > 0) differs.push(`${changed} block${changed === 1 ? '' : 's'} change`);
  const head = names ? `${andList(names)}: one place` : `one place in ${states.length} states`;
  return `${head}${differs.length ? `, ${andList(differs)}` : ''}; drawn as ${names ? names[0] : `in scene ${states[0].scene}`}`;
}

/** The scenes of `l` with a link out of the mark's blocks to one of its scenes. */
function sources(game: Game, l: Level, m: Mark): number[] {
  const out = l.group.scenes.filter((n) =>
    game.scenes[n].links.some(
      (k) =>
        m.scenes.includes(k.toScene) &&
        k.from.x >= (l.unrolled ? mapX(m.x) : m.x) &&
        k.from.y >= m.y &&
        k.from.x < (l.unrolled ? mapX(m.x) : m.x) + m.w &&
        k.from.y < m.y + m.h,
    ),
  );
  return out.length ? out : l.group.scenes;
}

/**
 * Every state's marks on one map: marks of one kind on the same blocks are one mark (their scenes
 * joined); a way out only some states have says which it leaves from, by name ("→20 from far")
 * or scene ("→7 from 3").
 */
function mergedMarks(game: Game, states: Level[], names?: string[]): Mark[] {
  const all = new Map<string, { mark: Mark; from: Set<number>; in: Set<number> }>();
  for (const [i, l] of states.entries())
    for (const m of l.marks) {
      const key = `${m.kind}:${m.x},${m.y},${m.w},${m.h}:${m.text ?? ''}`;
      const at = all.get(key) ?? { mark: { ...m, scenes: [] }, from: new Set<number>(), in: new Set<number>() };
      at.mark.scenes = [...new Set([...at.mark.scenes, ...m.scenes])].sort((a, b) => a - b);
      if (m.kind === 'exit') for (const n of sources(game, l, m)) at.from.add(n);
      at.in.add(i);
      all.set(key, at);
    }
  const order = { start: 0, exit: 1, end: 2 };
  const fromText = (from: Set<number>, seen: Set<number>) =>
    names
      ? andList([...seen].sort((a, b) => a - b).map((i) => names[i]))
      : markLabel(
          game,
          [...from].sort((a, b) => a - b),
        );
  return [...all.values()]
    .map(({ mark, from, in: seen }) =>
      mark.kind !== 'exit' || seen.size === states.length || mark.text
        ? mark
        : { ...mark, text: `${markLabel(game, mark.scenes)} from ${fromText(from, seen)}` },
    )
    .sort((a, b) => order[a.kind] - order[b.kind] || a.y - b.y || a.x - b.x);
}

/** One Level Map for levels that show one place: drawn from the first, every scene named, cropped to all their views, every mark kept. */
function merge(game: Game, states: Level[]): Level {
  const [first] = states;
  if (first.unrolled) {
    states = states.map((l) => ({
      ...l,
      area: { ...l.area, x: first.area.x },
      marks: l.marks.map((m) => ({ ...m, x: first.area.x + mapX(m.x - first.area.x) })),
    }));
  }
  const scenes = states.flatMap((l) => l.group.scenes).sort((a, b) => a - b);
  const names = stateNames(game, states);
  const note = statesNote(game, states, names);
  const marks = mergedMarks(game, states, names);
  // The first state chooses the coordinates for "Every block of the map": raw map marks for a
  // plain lap, or marks aligned to the first lap for a room cut.
  const mapMarks =
    first.unrolled && first.mapMarks
      ? mergedMarks(
          game,
          states.map((l) => ({ ...l, marks: l.mapMarks ?? l.marks.map(onMap) })),
          names,
        )
      : undefined;
  // Wrapped states can cut the same lap at different columns. Keep the first cut, take every
  // state's whole rows, then include the full rectangles of the marks drawn in that view.
  const start = mapMarks ? 0 : first.area.x;
  const whole = states.map((l) => (first.unrolled ? onLap(l.whole, start) : l.whole)).reduce(union);
  return {
    ...first,
    group: { ...first.group, scenes },
    area: states.map((l) => l.area).reduce(union),
    whole: first.unrolled ? (mapMarks ?? marks).reduce<Rect>(union, whole) : whole,
    mapMarks,
    marks,
    name: fromCp437(game.scenes[scenes[0]]?.desc ?? '') || first.name,
    note: first.note ? `${first.note} · ${note}` : note,
    states: states.length,
  };
}

/** The levels to print with each place shown once: levels that are states of one place (samePlace with the first of them) become one, where the first was. */
export function mergeStates(game: Game, levels: Level[]): Level[] {
  const groups: Level[][] = [];
  // Similarity is not transitive (in Out Loud, scene 3 matches both 2 and 4). Choose representatives
  // in scene order, with rooms of the same scene ordered by their position on the map.
  const byScene = [...levels].sort((a, b) => a.group.scenes[0] - b.group.scenes[0] || a.whole.y - b.whole.y || a.whole.x - b.whole.x);
  for (const l of byScene) {
    const g = groups.find((x) => samePlace(x[0], l));
    if (g) g.push(l);
    else groups.push([l]);
  }
  // Place each group where its first input appeared, preserving the author's room and page order.
  const pageFor = new Map<Level, Level>();
  for (const g of groups) {
    const page = g.length > 1 ? merge(game, g) : g[0];
    for (const l of g) pageFor.set(l, page);
  }
  return [...new Set(levels.map((l) => pageFor.get(l)!))];
}
