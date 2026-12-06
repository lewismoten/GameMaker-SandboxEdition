// Keyboard input for text-mode programs on the retro PC: a queue of key presses and
// a DOS style line editor (with DOSKEY-like history).
import type { TextScreen } from './textScreen';

export interface Key {
  key: string;
  /** The guided tour submitted this command at the DOS prompt. */
  fromTour?: boolean;
  code: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
}

/** Thrown into a program that is being stopped from outside (Computer.stopProgram). */
export class ProgramAborted extends Error {}

export class TextKeys {
  private queue: Key[] = [];
  private waiters: { resolve: (k: Key) => void; reject: (e: Error) => void }[] = [];
  /** Set while a program is being stopped: every wait for a key throws ProgramAborted. */
  private aborting = false;
  private interruptListeners = new Map<() => void, { discardKeys: boolean }>();
  private target?: EventTarget;
  enabled = true;
  /**
   * Something to wait for before a key is handed over (the BBS terminal's screen catching up
   * with the line), or undefined when there is nothing. Keys typed meanwhile stay queued.
   */
  gate?: () => Promise<void> | undefined;

  /** Resolves once the gate is open (what was sent is all on the screen). */
  async settled(): Promise<void> {
    for (let w = this.gate?.(); w; w = this.gate?.()) await w;
  }

  /** True while a program is being stopped (see abort). */
  get stopping(): boolean {
    return this.aborting;
  }

  private onKey = (e: Event) => {
    const k = e as KeyboardEvent;
    if (!this.enabled || k.metaKey) return;
    if (k.key === 'Shift' || k.key === 'Control' || k.key === 'Alt' || k.key === 'CapsLock') return;
    // Shift+Tab is the way out of the screen for a keyboard (the DOS programs here never read it), so focus is not trapped
    if (k.key === 'Tab' && k.shiftKey && !k.ctrlKey && !k.altKey) return;
    k.preventDefault();
    this.push({ key: k.key, code: k.code, ctrl: k.ctrlKey, shift: k.shiftKey, alt: k.altKey });
  };

  attach(target: EventTarget): void {
    this.detach();
    this.target = target;
    target.addEventListener('keydown', this.onKey);
  }

  detach(): void {
    this.target?.removeEventListener('keydown', this.onKey);
    this.target = undefined;
  }

  /** Feeds a key as if typed (used by the desk to "type" commands). */
  push(k: Key): void {
    if (k.key === 'Escape' && this.interruptListeners.size) {
      this.notifyInterrupt();
      return;
    }
    for (const { discardKeys } of this.interruptListeners.values()) if (discardKeys) return;
    const w = this.waiters.shift();
    if (w) w.resolve(k);
    else this.queue.push(k);
  }

  type(text: string, fromTour = false): void {
    for (const ch of text) this.push(ch === '\n' ? { ...key('Enter'), fromTour } : key(ch));
  }

  next(): Promise<Key> {
    if (this.aborting) return Promise.reject(new ProgramAborted());
    const wait = this.gate?.();
    if (wait) return wait.then(() => this.next());
    const k = this.queue.shift();
    if (k) return Promise.resolve(k);
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }

  /** Stops the program waiting for keys: its waits throw ProgramAborted until resume(). */
  abort(): void {
    this.aborting = true;
    this.queue.length = 0;
    const w = this.waiters;
    this.waiters = [];
    w.forEach((f) => f.reject(new ProgramAborted()));
    this.notifyInterrupt();
  }

  private notifyInterrupt(): void {
    // New registrations wait for the next Escape (or get their immediate Stop notice).
    // Compare registration identity so removing and rearming a callback cannot revisit it.
    const snapshot = [...this.interruptListeners];
    const errors: unknown[] = [];
    for (const [listener, registration] of snapshot) {
      if (this.interruptListeners.get(listener) !== registration) continue;
      try {
        listener();
      } catch (error) {
        errors.push(error);
      }
    }
    // Preserve failures for the caller after delivering the interrupt to everyone else.
    if (errors.length === 1) throw errors[0];
    if (errors.length) throw new AggregateError(errors, 'Interrupt listeners failed');
  }

  resume(): void {
    this.aborting = false;
  }

  /** Observe Stop/Escape immediately; optionally discard ordinary keys while this operation owns input. */
  onInterrupt(listener: () => void, { discardKeys = false } = {}): () => void {
    const registration = { discardKeys };
    this.interruptListeners.set(listener, registration);
    const unsubscribe = () => {
      if (this.interruptListeners.get(listener) === registration) this.interruptListeners.delete(listener);
    };
    const escape = this.queue.findIndex((k) => k.key === 'Escape');
    // Keep keys after an already queued Escape: they belong to the following prompt.
    if (discardKeys) this.queue.splice(0, escape >= 0 ? escape + 1 : this.queue.length);
    else if (escape >= 0) this.queue.splice(escape, 1);
    try {
      if (this.aborting || escape >= 0) listener();
    } catch (error) {
      unsubscribe();
      throw error;
    }
    return unsubscribe;
  }

  /** A key if one is waiting, else undefined. */
  poll(): Key | undefined {
    if (this.aborting) throw new ProgramAborted();
    return this.queue.shift();
  }

  clear(): void {
    this.queue.length = 0;
  }

  /** Uses up a waiting Ctrl+C or Ctrl+Break (DOS looks for one between a batch file's lines). */
  takeBreak(): boolean {
    if (this.aborting) throw new ProgramAborted();
    const i = this.queue.findIndex(isBreak);
    if (i < 0) return false;
    this.queue.splice(i, 1);
    return true;
  }

  /** Rejects pending waits by handing them Escape (used when a program is cut short). */
  cancel(): void {
    const w = this.waiters;
    this.waiters = [];
    w.forEach((f) => f.resolve(key('Escape')));
  }
}

/** Ctrl+C, or Ctrl+Break (Ctrl+Pause). */
export function isBreak(k: Key): boolean {
  return k.ctrl && (k.key === 'c' || k.key === 'C' || k.key === 'Pause' || k.key === 'Cancel');
}

export function key(k: string): Key {
  return { key: k, code: '', ctrl: false, shift: false, alt: false };
}

/** Reads a line at the cursor, echoing to the screen. Returns null for Ctrl+C. */
export async function readLine(screen: TextScreen, keys: TextKeys, history: string[] = [], maxLen = 120, a = 7): Promise<string | null> {
  return (await readSubmittedLine(screen, keys, history, maxLen, a))?.text ?? null;
}

/** The shell also needs to know who submitted the command when it dispatches it later. */
export async function readSubmittedLine(screen: TextScreen, keys: TextKeys, history: string[], maxLen = 120, a = 7) {
  // the prompt before it may still be arriving (the BBS on a slow line): start where it ends
  if (keys.gate) await keys.settled();
  let line = '';
  let pos = 0;
  let h = history.length;
  const startX = screen.cursorX;
  const startY = screen.cursorY;
  const redraw = (prevLen: number) => {
    screen.cursorX = startX;
    screen.cursorY = startY;
    screen.print(line + ' '.repeat(Math.max(0, prevLen - line.length)), a);
    const end = startY * 80 + startX + pos;
    screen.cursorX = end % 80;
    screen.cursorY = Math.min(24, Math.floor(end / 80));
  };
  for (;;) {
    const k = await keys.next();
    const prev = line.length;
    if (k.ctrl && (k.key === 'c' || k.key === 'C')) {
      screen.print('^C', a);
      return null;
    }
    if (k.key === 'Enter') {
      pos = line.length;
      redraw(prev);
      if (line.trim()) {
        if (history[history.length - 1] !== line) history.push(line);
      }
      return { text: line, fromTour: !!k.fromTour };
    }
    if (k.key === 'Escape') {
      line = '';
      pos = 0;
    } else if (k.key === 'Backspace') {
      if (pos > 0) {
        line = line.slice(0, pos - 1) + line.slice(pos);
        pos--;
      }
    } else if (k.key === 'Delete') line = line.slice(0, pos) + line.slice(pos + 1);
    else if (k.key === 'ArrowLeft') pos = Math.max(0, pos - 1);
    else if (k.key === 'ArrowRight') pos = Math.min(line.length, pos + 1);
    else if (k.key === 'Home') pos = 0;
    else if (k.key === 'End') pos = line.length;
    else if (k.key === 'ArrowUp' && h > 0) {
      line = history[--h];
      pos = line.length;
    } else if (k.key === 'ArrowDown') {
      h = Math.min(history.length, h + 1);
      line = history[h] ?? '';
      pos = line.length;
    } else if (k.key.length === 1 && line.length < maxLen) {
      line = line.slice(0, pos) + k.key + line.slice(pos);
      pos++;
    }
    redraw(prev);
  }
}
