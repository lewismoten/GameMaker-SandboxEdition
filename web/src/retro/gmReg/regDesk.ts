// What CHK.EXE is asking right now, for the desk around the PC: while GM wants a word from the
// Owner's Guide the desk opens the guide beside the monitor, and while it wants a name and
// registration number (GM REGISTER, or the copy check) it puts the registration card there.
// Kept free of other imports so the desk can listen without loading the PC.

export type RegAsk =
  /** manualcheck(): a word from the Owner's Guide (or register instead). */
  | { kind: 'question'; page: number; paragraph: number; word: number }
  /** regi(): GM REGISTER asking for the name and number from the card. */
  | { kind: 'register' }
  /** GM's menu, running unregistered after the copy check: the card can still register it. */
  | { kind: 'unregistered' };

/**
 * How the card's apply went (undefined: registered, nothing to add). `error`: refused, nothing
 * registered; `field` says which box is wrong, and is absent when the trouble was storage.
 * `warning`: registered all the same, with something to say (this visit only). `gone`: saved,
 * but the card was taken off the desk (GM went on or left) before the save finished, so there is
 * no one left to tell: the card says nothing and keeps its hands off the keyboard.
 */
export type ApplyResult = { error: string; field?: 'name' | 'number' } | { warning: string } | { gone: true };

export interface RegDesk {
  ask: RegAsk;
  /** The serial number CHK.EXE read out of PLAYGAME.EXE: printed on the card, and what RSD's reply must fit. */
  serial: number;
  /**
   * Writes PLAYGAME.REG as regi() did and lets GM go on. A second call while the first one's save
   * is pending gets the first one's result.
   */
  apply(name: string, number: string): Promise<ApplyResult | undefined>;
  /** Types on GM's keyboard (for a phone with no keyboard: the copy check's answer). */
  type?(text: string): void;
}

type Listener = (desk: RegDesk | null) => void;

let current: RegDesk | null = null;
const listeners = new Set<Listener>();

/** CHK.EXE: what it is asking now (null when it isn't). */
export function setRegDesk(desk: RegDesk | null): void {
  current = desk;
  listeners.forEach((l) => l(desk));
}

/** The desk: told now and at every change; returns the way to stop listening. */
export function onRegDesk(l: Listener): () => void {
  listeners.add(l);
  l(current);
  return () => void listeners.delete(l);
}
