// The title demo's bubble lesson, judged from the monster numbers on the map each tick: the
// bubble must be seen at every stage, in order (whole, mid, small, then the sparkle it leaves),
// and none may be left at the end. Used by demoCheck.ts.
import { BUBBLE, BUBBLE_MID, BUBBLE_SMALL, BUBBLES, TWINKLE } from '../src/monsters';

/** The stages the demo must show, in the order they must first appear. */
const ORDER = [BUBBLE, BUBBLE_MID, BUBBLE_SMALL, TWINKLE];

/** Returns what went wrong with the bubble's stages over these ticks, or null when all is well. */
export function bubbleStagesProblem(ticks: readonly (readonly number[])[]): string | null {
  const first = ORDER.map((id) => ticks.findIndex((ids) => ids.includes(id)));
  const missing = ORDER.filter((_, i) => first[i] < 0);
  if (missing.length) return `never saw monster ${missing.join(', ')} (stages ${ORDER.join(' → ')})`;
  for (let i = 1; i < ORDER.length; i++) {
    if (first[i] < first[i - 1]) return `monster ${ORDER[i]} appeared before monster ${ORDER[i - 1]}`;
  }
  const last = ticks.at(-1) ?? [];
  if (last.some((id) => BUBBLES.includes(id))) return 'a bubble is still there at the end';
  return null;
}
