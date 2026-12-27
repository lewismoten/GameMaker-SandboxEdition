// Where the tour puts things, as plain math (no DOM): a host beside the control it points at,
// on top of one it presses, and a speech bubble near its speaker that stays on screen and off
// the control being shown.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, hi < lo ? lo : v));

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Where a host of `size` stands by `target` in a `view` (whose bottom `floor` pixels the
 * captions bar covers): beside it on the side with room, its feet level with the target's
 * bottom; under it when the target is up in the header; at its corner when it is wide.
 * A press puts the host on top of it instead.
 */
export function standBy(target: Rect, size: Size, view: Size, floor: number, press = false): Point {
  const pad = 6;
  const maxY = view.h - floor - size.h;
  const maxX = view.w - size.w;
  if (press) {
    const top = target.y - size.h + Math.min(10, target.h / 3);
    return { x: clamp(target.x + target.w / 2 - size.w / 2, 0, maxX), y: clamp(top < 0 ? target.y + target.h - 4 : top, 0, maxY) };
  }
  // up in the bar: stand just under it
  if (target.y + target.h < size.h + pad) return { x: clamp(target.x + target.w / 2 - size.w / 2, 0, maxX), y: clamp(target.y + target.h + pad, 0, maxY) };
  const feet = clamp(target.y + target.h - size.h, 0, maxY);
  if (target.x - size.w - pad >= 0 && target.w < view.w * 0.6) return { x: target.x - size.w - pad, y: feet };
  if (target.x + target.w + pad + size.w <= view.w && target.w < view.w * 0.6) return { x: target.x + target.w + pad, y: feet };
  // wide, or no room at either side: over its bottom-left corner, or under it when that is on screen
  if (target.y + target.h + pad + size.h <= view.h - floor) return { x: clamp(target.x + 8, 0, maxX), y: target.y + target.h + pad };
  return { x: clamp(target.x + 8, 0, maxX), y: feet };
}

type Side = 'above' | 'below' | 'right' | 'left';

/**
 * A speech bubble of `size` for a speaker at `anchor`: above it if there is room, else below,
 * right or left, preferring a place that doesn't cover `avoid` (the control being shown), and
 * always inside the view with a margin. `tail` is where along the bubble's edge its tail
 * points at the speaker.
 */
export function placeBubble(
  anchor: Rect,
  size: Size,
  view: Size,
  floor: number,
  avoid?: Rect,
  margin = 8,
  others: readonly Rect[] = [],
  top = margin,
): Point & { side: Side; tail: number } {
  const bottom = view.h - floor - margin;
  const cx = anchor.x + anchor.w / 2;
  const cy = anchor.y + anchor.h / 2;
  const gap = 12;
  const options: (Point & { side: Side })[] = [
    { side: 'above', x: cx - size.w / 2, y: anchor.y - gap - size.h },
    { side: 'below', x: cx - size.w / 2, y: anchor.y + anchor.h + gap },
    { side: 'right', x: anchor.x + anchor.w + gap, y: cy - size.h / 2 },
    { side: 'left', x: anchor.x - gap - size.w, y: cy - size.h / 2 },
  ];
  const hosts = [anchor, ...others].filter((r) => r.x + r.w > 0 && r.x < view.w && r.y + r.h > 0 && r.y < bottom);
  // Host edges and viewport edges include every free rectangular pocket, even when a
  // second host blocks all four preferred positions beside the speaker.
  const xs = [margin, view.w - margin - size.w, cx - size.w / 2, ...hosts.flatMap((r) => [r.x - gap - size.w, r.x + r.w + gap])];
  const ys = [top, bottom - size.h, cy - size.h / 2, ...hosts.flatMap((r) => [r.y - gap - size.h, r.y + r.h + gap])];
  for (const x of xs)
    for (const y of ys) {
      const side: Side = y + size.h <= anchor.y ? 'above' : y >= anchor.y + anchor.h ? 'below' : x >= anchor.x + anchor.w ? 'right' : 'left';
      options.push({ x, y, side });
    }
  const inView = options.map((o) => ({ ...o, x: clamp(o.x, margin, view.w - margin - size.w), y: clamp(o.y, top, bottom - size.h) }));
  // a bubble beside the speaker, a corner's width off at most: past that it reads as nobody's
  const reach = 1.25 * Math.hypot((size.w + anchor.w) / 2 + gap, (size.h + anchor.h) / 2 + gap);
  const cost = (o: Point & { side: Side }, i: number) => {
    const r = { x: o.x, y: o.y, w: size.w, h: size.h };
    const distance = Math.hypot(o.x + size.w / 2 - cx, o.y + size.h / 2 - cy);
    // Protect every host before considering control overlap or distance. A large control
    // must never make covering a character appear cheaper than using a free position, nor
    // send the bubble across the screen from its speaker to find a free pocket.
    return [hosts.reduce((sum, host) => sum + overlap(r, host), 0), distance > reach ? 1 : 0, avoid ? overlap(r, avoid) : 0, distance + i * 2];
  };
  let best = 0;
  inView.forEach((o, i) => {
    const next = cost(o, i),
      previous = cost(inView[best], best);
    const different = next.findIndex((value, k) => value !== previous[k]);
    if (different >= 0 && next[different] < previous[different]) best = i;
  });
  const p = inView[best];
  const along = p.side === 'above' || p.side === 'below' ? cx - p.x : cy - p.y;
  const length = p.side === 'above' || p.side === 'below' ? size.w : size.h;
  return { ...p, tail: clamp(along, 16, length - 16) };
}

/** Where a host waits off the stage: just past the left or right edge, standing on the floor. */
export const offStage = (size: Size, view: Size, floor: number, right: boolean): Point => ({
  x: right ? view.w + 8 : -size.w - 8,
  y: view.h - floor - size.h - 8,
});

/** How long a walk from `a` to `b` takes: a steady pace, never a crawl or a jump. */
export const walkMs = (a: Point, b: Point): number => clamp(Math.hypot(b.x - a.x, b.y - a.y) / 0.6, 250, 1800);

/** The share of a control the bar would cover. */
const barOverlap = (control: Rect, bar: Rect): number => {
  const w = Math.min(control.x + control.w, bar.x + bar.w) - Math.max(control.x, bar.x);
  const h = Math.min(control.y + control.h, bar.y + bar.h) - Math.max(control.y, bar.y);
  return w > 0 && h > 0 ? (w * h) / Math.max(1, control.w * control.h) : 0;
};

/** The bar goes to the top when the control sits under it at the bottom (a fixed footer, a tall panel) and the top hides less of the control than the bottom does (a tall panel the window can't clear). */
export const barOnTop = (control: Rect, bottom: Rect, top: Rect): boolean => {
  const under = barOverlap(control, bottom);
  return under > 0.08 && under > barOverlap(control, top);
};

/** Whether a control lies wholly outside a box (scrolled out of the part of a scrolling box that shows). */
export const outside = (control: Rect, box: Rect): boolean =>
  control.x + control.w <= box.x || control.x >= box.x + box.w || control.y + control.h <= box.y || control.y >= box.y + box.h;

/**
 * A ring that holds a turning thing at any angle: a square of `side` (its untransformed length
 * with room for the turn) on the center of what it is centered in (`within`), not on its own
 * moving bounds.
 */
export const steadyRect = (within: Rect, side: number): Rect => ({
  x: within.x + within.w / 2 - side / 2,
  y: within.y + within.h / 2 - side / 2,
  w: side,
  h: side,
});
