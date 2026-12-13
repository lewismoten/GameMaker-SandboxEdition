// New link positions must not put an entrance on an exit, or give two exits the same block.
import { ADVTYPE, type Game, type Point } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { MLEN, MWID } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { exitsOf, waysInto } from './linkSpots';

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

/** Keep a new link's preferred block if free, else scan the map once from the fallback origin. */
export function freeBlock(preferred: Point, blocked: (at: Point) => boolean, start = { x: 0, y: 0 }): Point | undefined {
  if (!blocked(preferred)) return { ...preferred };
  for (let dy = 0; dy < MWID; dy++) {
    for (let dx = 0; dx < MLEN; dx++) {
      const at = { x: (start.x + dx) % MLEN, y: (start.y + dy) % MWID };
      if (!blocked(at)) return at;
    }
  }
  return undefined;
}

export function exitConflict(game: Game, scene: number, at: Point, exceptLink = -1): boolean {
  if (game.scenes[scene]?.gametype !== ADVTYPE) return false;
  return exitsOf(game, [scene]).some((e) => e.link !== exceptLink && same(e.at, at)) || waysInto(game, [scene]).some((w) => same(w.at, at));
}

export function entranceConflict(game: Game, scene: number, at: Point): boolean {
  return exitsOf(game, [scene]).some((e) => same(e.at, at));
}
