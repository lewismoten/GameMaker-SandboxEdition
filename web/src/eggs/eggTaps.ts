// The inspector can clear tap progress without loading any gated game data.
import { EGGS_CHANGED } from './eggState';

/** How many taps open the rotten egg. */
export const TAPS = 13;

/**
 * How far the rotten egg has been tapped (0 whole .. TAPS crumbled open, to the IOU inside),
 * remembered in this browser only. It used to be a yes/no 'gm-egg-hatched' = '1' (open).
 */
export const TAPS_KEY = 'gm-egg-taps';
const OLD_HATCHED_KEY = 'gm-egg-hatched';

export const clampTaps = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(TAPS, Math.floor(n))) : 0);

/** The stored tap count, from the new key if set, else the old open/shut flag. */
export function parseTaps(taps: string | null, oldHatched: string | null): number {
  if (taps !== null && taps.trim() !== '') return clampTaps(Number(taps));
  return oldHatched === '1' ? TAPS : 0;
}

/** Kept here too, for private mode (no storage): it then lasts until the page closes. */
let held = 0;

export function eggTaps(): number {
  try {
    return parseTaps(localStorage.getItem(TAPS_KEY), localStorage.getItem(OLD_HATCHED_KEY));
  } catch {
    return held;
  }
}

/** Set the tap count (EGG.EXE, or the viewer as it is tapped); the desk redraws the cake stand. */
export function setEggTaps(n: number): void {
  const t = clampTaps(n);
  held = t;
  try {
    if (t) localStorage.setItem(TAPS_KEY, String(t));
    else localStorage.removeItem(TAPS_KEY);
    localStorage.removeItem(OLD_HATCHED_KEY);
  } catch {
    /* private mode: it stays as it is until the page closes */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EGGS_CHANGED));
}

/** The rotten egg is open: crumbled to the IOU inside. */
export const isHatched = (): boolean => eggTaps() >= TAPS;

/** The rotten egg's crack stage in words: "whole", "cracked 5/13" or "IOU note". */
export const tapsText = (taps: number): string => (taps >= TAPS ? 'IOU note' : taps > 0 ? `cracked ${taps}/${TAPS}` : 'whole');
