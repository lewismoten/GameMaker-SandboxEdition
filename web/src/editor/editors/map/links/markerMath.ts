// The map editor's link markers in numbers, with no DOM: which ways in and exits of the
// integrator's links (integrator/linkSpots.ts) are on this map, where a marker sits at a zoom,
// which block a pointer is over while one is dragged, and where an arrow key nudges it.
import { nativeCell } from '../mapWrap';
import type { Game, Point } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { MLEN, MWID } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { exitsOf, sceneName, sourceName, waysInto, type Exit, type WayIn } from '../../integrator/linkSpots';

/** A marker on the map: a way in (where a link lands the hero) or an exit (where one leaves). */
export type Marker =
  { kind: 'in'; key: string; at: Point; label: string; start: boolean; way: WayIn } | { kind: 'out'; key: string; at: Point; label: string; exit: Exit };

/** Several arrivals, or several exits, on one block share one marker with a count badge. */
export interface MarkerGroup {
  key: string;
  kind: Marker['kind'];
  at: Point;
  markers: Marker[];
  /** How many differ: exact duplicates (same scene, destination scene and entrance) count once. */
  distinct: number;
}

/** The smallest a marker gets on screen (a 24-pixel target), whatever the zoom. */
export const MIN_MARK = 24;

/** The markers for the scenes that play this map: ways in first, then exits, in link order. */
export function mapMarkers(game: Game, scenes: readonly number[]): Marker[] {
  const several = scenes.length > 1;
  const ins: Marker[] = waysInto(game, scenes).map((w) => ({
    kind: 'in',
    key: `in:${w.from}:${w.link}`,
    at: w.at,
    start: w.from === 0 && w.link === 0,
    label: `Way in from ${sourceName(game, w)}${several ? ` to ${sceneName(game, w.to)}` : ''}, at ${w.at.x},${w.at.y}`,
    way: w,
  }));
  const outs: Marker[] = exitsOf(game, scenes).map((e) => ({
    kind: 'out',
    key: `out:${e.scene}:${e.link}`,
    at: e.at,
    label: `${several ? `${sceneName(game, e.scene)} ` : ''}Exit ${e.link + 1} to ${e.to === e.scene ? '↻ this scene' : sceneName(game, e.to)}, at ${e.at.x},${e.at.y}${
      e.shadowedBy !== undefined ? ` (never taken: exit ${e.shadowedBy + 1} is on the same block)` : ''
    }`,
    exit: e,
  }));
  return [...ins, ...outs];
}

/** Whether two blocks are within `r` blocks of each other on both axes, counting across the map's edges (they meet in play). */
export function nearBlock(a: Point, b: Point, r: number): boolean {
  const gap = (u: number, v: number, n: number) => Math.min(Math.abs(u - v), n - Math.abs(u - v));
  return gap(a.x, b.x, MLEN) <= r && gap(a.y, b.y, MWID) <= r;
}

/** A marker's box in map pixels: the block, grown round its middle to at least MIN_MARK; `stack` shifts markers on one block apart. */
export function markerBox(at: Point, block: number, stack = 0): { left: number; top: number; size: number } {
  const size = Math.max(MIN_MARK, block);
  const shift = stack * 6;
  return { left: at.x * block + block / 2 - size / 2 + shift, top: at.y * block + block / 2 - size / 2 + shift, size };
}

/** The block under a point of the window, for a map drawn in `rect` (kept on the map). */
export function cellAtPoint(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): Point {
  const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
  return {
    x: clamp(Math.floor(((clientX - rect.left) / rect.width) * MLEN), MLEN),
    y: clamp(Math.floor(((clientY - rect.top) / rect.height) * MWID), MWID),
  };
}

/** Where an arrow key moves a marker (Shift: 10 blocks), or undefined for any other key or at a bounded edge. */
export function nudge(at: Point, key: string, shift = false, wrapped = false): Point | undefined {
  const d = shift ? 10 : 1;
  const step: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
  const s = step[key];
  if (!s) return undefined;
  if (wrapped) return nativeCell({ x: at.x + s[0], y: at.y + s[1] });
  const next = { x: Math.max(0, Math.min(MLEN - 1, at.x + s[0])), y: Math.max(0, Math.min(MWID - 1, at.y + s[1])) };
  return next.x === at.x && next.y === at.y ? undefined : next;
}

/** How many markers before this one sit on the same block (to fan them out). */
export function stackIndex(markers: readonly Marker[], i: number): number {
  const { x, y } = markers[i].at;
  return markers.slice(0, i).filter((m) => m.at.x === x && m.at.y === y).length;
}

/** Markers of one kind sharing a block, in map order. Singletons stay single-marker groups. */
export function markerGroups(markers: readonly Marker[]): MarkerGroup[] {
  const groups = new Map<string, MarkerGroup>();
  for (const marker of markers) {
    const key = `${marker.kind}:${marker.at.x},${marker.at.y}`;
    const group = groups.get(key) ?? { key: `${marker.kind}-group:${marker.at.x},${marker.at.y}`, kind: marker.kind, at: marker.at, markers: [], distinct: 0 };
    group.markers.push(marker);
    group.distinct = new Set(group.markers.map(sameness)).size;
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** What makes two markers on a block the same thing to the author. */
function sameness(m: Marker): string {
  return m.kind === 'out' ? `out:${m.exit.scene}:${m.exit.to}:${m.exit.toAt.x},${m.exit.toAt.y}` : m.key;
}
