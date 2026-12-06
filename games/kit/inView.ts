// In-view check: replays a game's walkthrough on the engine and checks that something the player
// must watch (a timer bar, a meter, a sign) is on screen while they play. Each rule names a scene
// and one or more rectangles of map cells (world blocks, the map editor's numbers); every frame of
// that scene, at least one of the rectangles must be wholly inside the 312x196 picture PLAYGAME
// shows (CropScreen, engine/render.ts VISIBLE_W/H). It sees only the walkthrough's route, not every
// way a player could scroll, so a pass is a good sign, not a proof.
//
// Run it with inViewCheck.ts.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Walkthrough } from '../../web/src/walkthrough/format';
import { BLEN, MLEN, MWID, type World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import { VISIBLE_H, VISIBLE_W } from '@lewismoten/gamemaker-sandbox-engine/engine/render';
import { replay } from './walkthrough';

/** A rectangle of map cells: x, y of its top-left cell, its width and height in cells. */
export type CellRect = [number, number, number, number];
export interface InViewRule {
  scene: number;
  rects: CellRect[];
  /** Only the frames the hero stands with his feet in this map row (chr.y, no pixel offset): leaves out jumps and falls. */
  standing?: number;
}
export interface InViewResult {
  scene: number;
  /** Frames of the scene played, and the frames none of the rule's rectangles was wholly in view. */
  frames: number;
  missed: number[];
}

/** The top-left pixel of map cell (x, y) on the screen, from the view's block and scroll. */
function cellPixel(w: World, x: number, y: number): [number, number] {
  // OpenAI Codex (GPT-6): follow renderWorld's map wrap before applying the pixel scroll.
  return [((x - w.mx + MLEN) % MLEN) * BLEN - w.scroll.nx - w.scroll.littleShiftx, ((y - w.my + MWID) % MWID) * BLEN - w.scroll.ny - w.scroll.littleShifty];
}

/** Check the starting map cell and dimensions. A rectangle may extend across a map seam. */
function checkCellRect(r: readonly number[]): CellRect {
  if (r.length !== 4 || !r.every(Number.isInteger) || r[2] <= 0 || r[3] <= 0)
    throw new Error(`--rect needs x,y,w,h: four whole numbers, width and height above 0 (got ${r.join(',')})`);
  if (r[0] < 0 || r[0] >= MLEN || r[1] < 0 || r[1] >= MWID)
    throw new Error(`--rect starting cell must be in columns 0–${MLEN - 1} and rows 0–${MWID - 1} (got ${r[0]},${r[1]})`);
  return r as CellRect;
}

/** A --rect argument, "x,y,w,h", as a cell rectangle. */
export function parseCellRect(s: string): CellRect {
  return checkCellRect(s.split(',').map((n) => (n.trim() === '' ? NaN : Number(n))));
}

/** Whether the whole rectangle is inside the shown picture. */
export function rectInView(w: World, rect: CellRect): boolean {
  const [x, y, wd, ht] = checkCellRect(rect);
  const [px, py] = cellPixel(w, x, y);
  return px >= 0 && py >= 0 && px + wd * BLEN <= VISIBLE_W && py + ht * BLEN <= VISIBLE_H;
}

function readWalk(id: string): Walkthrough {
  const games = join(dirname(fileURLToPath(import.meta.url)), '..');
  const path = join(games, id, 'walkthrough.json');
  if (!existsSync(path)) throw new Error(`${id} has no walkthrough.json`);
  return JSON.parse(readFileSync(path, 'utf8')) as Walkthrough;
}

/** Plays the walkthrough and checks each rule, every frame of its scene. */
export async function inViewOfGame(id: string, rules: InViewRule[]): Promise<InViewResult[]> {
  const results = rules.map((r) => ({ scene: r.scene, frames: 0, missed: [] as number[] }));
  await replay(id, readWalk(id), {
    onWorld(w, scene, frame) {
      rules.forEach((r, i) => {
        if (r.scene !== scene) return;
        if (r.standing !== undefined && (w.chr.y[0] !== r.standing || w.chr.y[1] !== 0)) return;
        results[i].frames++;
        if (!r.rects.some((rect) => rectInView(w, rect))) results[i].missed.push(frame);
      });
    },
  });
  return results;
}

/** The map cells each scene ever shows (any part of the cell), as sorted, distinct canonical rows and columns. */
export async function rowsOfGame(id: string): Promise<Map<number, { rows: number[]; cols: number[] }>> {
  const seen = new Map<number, { rows: Set<number>; cols: Set<number> }>();
  await replay(id, readWalk(id), {
    onWorld(w, scene) {
      const [px, py] = cellPixel(w, w.mx, w.my);
      const top = w.my + Math.floor(-py / BLEN);
      const bottom = w.my + Math.ceil((VISIBLE_H - py) / BLEN) - 1;
      const left = w.mx + Math.floor(-px / BLEN);
      const right = w.mx + Math.ceil((VISIBLE_W - px) / BLEN) - 1;
      const s = seen.get(scene) ?? { rows: new Set<number>(), cols: new Set<number>() };
      // OpenAI Codex (gpt-6.1-sol): wrap every visible cell before combining frames so gaps survive.
      for (let row = top; row <= bottom; row++) s.rows.add(((row % MWID) + MWID) % MWID);
      for (let col = left; col <= right; col++) s.cols.add(((col % MLEN) + MLEN) % MLEN);
      seen.set(scene, s);
    },
  });
  return new Map([...seen].map(([scene, s]) => [scene, { rows: [...s.rows].sort((a, b) => a - b), cols: [...s.cols].sort((a, b) => a - b) }]));
}
