// Renders part of a level (blocks plus the monsters standing on it) into a picture, for
// the level cards, the manual and design previews.
import type { Block } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import type { GameMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import type { Monster } from '@lewismoten/gamemaker-sandbox-engine/formats/monster';
import { orientIndex } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { Pixels } from './pixels';

/**
 * The top map row of the screen PLAYGAME opens a scene with: the hero's own block (his feet) starts on the screen's sixth row.
 * `hero` is his sprites (the first one's column picks them). It holds only until the screen first scrolls up or down; after a
 * climb or a drop the screen rests somewhere else (33 pixels past center), so ask the bot's run: kit/cameraLog.ts.
 */
export function openingTop(hero: { x: number; y: number }[]): number {
  if (hero.length === 0) return 0;
  const col = hero[0].x;
  return Math.max(...hero.filter((s) => s.x === col).map((s) => s.y)) + 1 - 6;
}

/**
 * `w` by `h` blocks of the map from block (`x0`, `y0`). The corner may sit part way into a block (the engine's screen does,
 * to the pixel, after it scrolls: kit/cameraLog.ts); the picture is still `w` by `h` blocks.
 */
export function renderRegion(
  map: GameMap,
  bg: Block[],
  mbl: Block[],
  mons: Monster[],
  x0: number,
  y0: number,
  w: number,
  h: number,
  extra: { pixels: Uint8Array; x: number; y: number }[] = [],
): Pixels {
  const fx = Math.round((x0 - Math.floor(x0)) * 20);
  const fy = Math.round((y0 - Math.floor(y0)) * 20);
  if (fx || fy || !Number.isInteger(x0) || !Number.isInteger(y0))
    return renderRegion(map, bg, mbl, mons, Math.floor(x0), Math.floor(y0), w + (fx ? 1 : 0), h + (fy ? 1 : 0), extra).crop(fx, fy, w * 20, h * 20);
  const p = new Pixels(w * 20, h * 20);
  for (let by = 0; by < h; by++)
    for (let bx = 0; bx < w; bx++) {
      // cells outside the 100 by 100 map stay black (index 0)
      if (x0 + bx < 0 || x0 + bx >= 100 || y0 + by < 0 || y0 + by >= 100) continue;
      const b = bg[map.blocks[(y0 + by) * 100 + x0 + bx]];
      for (let i = 0; i < 400; i++) p.px[(by * 20 + Math.floor(i / 20)) * p.w + bx * 20 + (i % 20)] = b.pixels[i];
    }
  const sprite = (pix: Uint8Array, sx: number, sy: number, orient = 0) => {
    for (let y = 0; y < 20; y++)
      for (let x = 0; x < 20; x++) {
        const c = pix[orientIndex(orient, x, y)];
        if (c !== 255) p.set(sx + x, sy + y, c);
      }
  };
  for (const pm of map.monsters) {
    if (pm.monnum >= 64) continue;
    const m = mons[pm.monnum];
    const pic = m?.pic[0][0];
    if (pic === undefined || pic >= 100) continue;
    if (pm.curx < x0 || pm.cury < y0 || pm.curx >= x0 + w || pm.cury >= y0 + h) continue;
    sprite(mbl[pic].pixels, (pm.curx - x0) * 20, (pm.cury - y0) * 20);
  }
  for (const e of extra) sprite(e.pixels, (e.x - x0) * 20, (e.y - y0) * 20);
  return p;
}
