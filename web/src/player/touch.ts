// On-screen controls for touch screens: a direction pad (slide a thumb around it, diagonals
// too), a button for every other key the current character's sequences use, and
// Esc/F1/F2/Enter. Buttons send scan codes, as if the keys were pressed. What the pad sends
// for each direction, and which keys that leaves off the strip, is moveKeys.ts's.
//
// The screen keeps all the room it can; the controls float over the player, see-through
// until pressed (player.css): upright (9:16) the screen sits at the top with the pad and
// buttons over the black below it, sideways (16:9) they float over the screen's edges.
// 🎮 hides them (remembered).
import type { Keyboard } from '@lewismoten/gamemaker-sandbox-engine/input/keyboard';
import { scanName } from '@lewismoten/gamemaker-sandbox-engine/input/scancodes';
import type { Sequence } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { padPlan, type PadPlan, type Sector } from './moveKeys';
import { actionPages, MAX_ACTIONS } from './actionPages';
import { actionLabel, keyNames } from './actionLabels';

const UP = 72;
const LEFT = 75;
const RIGHT = 77;
const DOWN = 80;

/** The arrows lit for each of the pad's directions (a diagonal lights its two). */
const LIT: Record<Sector, number[]> = {
  0: [RIGHT],
  1: [DOWN, RIGHT],
  2: [DOWN],
  3: [DOWN, LEFT],
  4: [LEFT],
  [-3]: [UP, LEFT],
  [-2]: [UP],
  [-1]: [UP, RIGHT],
};

/** The pad's direction for a thumb at (dx, dy) from its center, or undefined in the dead zone in the middle. */
export function padSector(dx: number, dy: number, radius: number): Sector | undefined {
  if (Math.hypot(dx, dy) < radius * 0.25) return undefined;
  // Eight 45° sectors. Screen y grows downward, so positive angles are below center; ±4 are
  // both "left" (atan2 wraps at ±180°).
  const s = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return (s === -4 ? 4 : s) as Sector;
}

/** An action button's width and height, and the gap between buttons (player.css). */
const ACTION = 64;
const ACTION_GAP = 10;

/** The pad of a character with nothing but the arrows (before the first frame, or no character). */
const ARROWS_ONLY = padPlan([]);

/** 'portrait' when the player is taller than (about) square. */
// Up to 15% wider than tall still counts as portrait.
export function touchLayout(width: number, height: number): 'portrait' | 'landscape' {
  return width < height * 1.15 ? 'portrait' : 'landscape';
}

/** A short label for a key on a touch button. */
export function touchLabel(scan: number): string {
  const short: Record<number, string> = { 76: '5', 57: 'Space', 28: 'Enter', 29: 'Ctrl', 56: 'Alt', 42: 'Shift', 54: 'Shift', 15: 'Tab', 14: '⌫' };
  return short[scan] ?? scanName(scan).replace(/ \/ .*/, '');
}

export function actionScans(sequences: readonly Pick<Sequence, 'key'>[], covered: ReadonlySet<number>): number[] {
  // Leaves out the pad's keys, Esc and F1-F10 (only F1 and F2 have buttons, in the fixed row).
  const scans = sequences.map((s) => s.key >> 8);
  return [...new Set(scans.filter((s) => s && !covered.has(s) && s !== 1 && !(s >= 59 && s <= 68)))];
}

const HIDE_KEY = 'gm-touch-controls';

/** The visitor hid the touch controls (they stay hidden in every game until shown again). */
function touchHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === 'hidden';
  } catch {
    return false;
  }
}

export class TouchControls {
  readonly el: HTMLElement;
  private actions: HTMLElement;
  private shown = '';
  private page = 0;
  /** The most action buttons that fit at once (fitMax). */
  private max = MAX_ACTIONS;
  private keys: number[] = [];
  private names = new Map<number, string>();
  private padDown = new Set<number>();
  private plan: PadPlan = ARROWS_ONLY;
  private planFor?: readonly Sequence[];
  private sector?: Sector;
  private arrows: Record<number, HTMLElement> = {};
  private resize?: ResizeObserver;

  /** `controls`: the game's controls.json (what each key does), so buttons say "Throw a star" and not "Enter". */
  constructor(
    private keyboard: Keyboard,
    controls?: unknown,
  ) {
    this.names = keyNames(controls);
    this.el = document.createElement('div');
    this.el.className = 'gm-touch';
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());

    const pad = document.createElement('div');
    pad.className = 'gm-pad';
    pad.setAttribute('role', 'group');
    pad.setAttribute('aria-label', 'Direction pad');
    const arrows = this.arrows;
    for (const [scan, label, area] of [
      [UP, '▲', 'up'],
      [LEFT, '◀', 'left'],
      [RIGHT, '▶', 'right'],
      [DOWN, '▼', 'down'],
    ] as [number, string, string][]) {
      const s = document.createElement('span');
      s.className = `gm-arrow gm-${area}`;
      s.textContent = label;
      s.setAttribute('aria-hidden', 'true'); // (the pad is one control, named as a group)
      pad.append(s);
      arrows[scan] = s;
    }
    // The thumb's offset from the pad's center, with the pad's half width as the radius.
    const steer = (e: PointerEvent) => {
      const r = pad.getBoundingClientRect();
      this.steerTo(padSector(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), r.width / 2));
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      // Capture keeps the thumb steering even when it slides off the pad.
      pad.setPointerCapture?.(e.pointerId);
      steer(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (pad.hasPointerCapture?.(e.pointerId) || e.buttons) steer(e);
    });
    const release = () => this.steerTo(undefined);
    pad.addEventListener('pointerup', release);
    pad.addEventListener('pointercancel', release);
    pad.addEventListener('lostpointercapture', release);

    this.actions = document.createElement('div');
    this.actions.className = 'gm-actions';
    const sys = document.createElement('div');
    sys.className = 'gm-sys';
    sys.append(this.button(1, 'Esc'), this.button(59, 'F1'), this.button(60, 'F2'), this.button(28, 'Enter'), this.toggle());
    this.el.append(sys, pad, this.actions);
  }

  /** The switch that hides the controls (to see the whole screen, or to play with a keyboard), remembered. */
  private toggle(): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gm-touch-toggle';
    b.textContent = '🎮';
    const set = (hidden: boolean) => {
      this.el.classList.toggle('gm-touch-hidden', hidden);
      b.setAttribute('aria-pressed', String(!hidden));
      b.setAttribute('aria-label', 'Touch controls');
      b.title = hidden ? 'Show the touch controls' : 'Hide the touch controls';
    };
    set(touchHidden());
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // the game keeps the focus
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const hidden = !this.el.classList.contains('gm-touch-hidden');
      if (hidden) this.releaseAll();
      set(hidden);
      try {
        localStorage.setItem(HIDE_KEY, hidden ? 'hidden' : 'shown');
      } catch {
        /* private mode */
      }
    });
    return b;
  }

  /** Adds the controls to the player and keeps their layout matched to its shape. */
  attach(container: HTMLElement): void {
    container.classList.add('has-touch');
    container.append(this.el);
    const fit = () => {
      const layout = touchLayout(container.clientWidth, container.clientHeight);
      container.classList.toggle('touch-portrait', layout === 'portrait');
      container.classList.toggle('touch-landscape', layout === 'landscape');
      const max = this.fitMax();
      if (max !== this.max) {
        this.max = max;
        this.drawActions();
      }
    };
    fit();
    if (typeof ResizeObserver !== 'undefined') {
      this.resize = new ResizeObserver(fit);
      this.resize.observe(container);
    }
  }

  detach(): void {
    this.resize?.disconnect();
    this.releaseAll();
  }

  private releaseAll(): void {
    for (const s of this.padDown) this.keyboard.inject(s, false);
    this.padDown.clear();
    this.sector = undefined;
    this.el.querySelectorAll('.gm-arrow.down').forEach((e) => e.classList.remove('down'));
    // (a held button lets go of its key the way a lost finger does)
    this.el.querySelectorAll('button.down').forEach((b) => b.dispatchEvent(new Event('pointercancel')));
  }

  /** Holds the pad toward `sector` (or lets go): its arrows light, and its keys go down. */
  private steerTo(sector: Sector | undefined): void {
    this.sector = sector;
    const lit = new Set(sector === undefined ? [] : LIT[sector]);
    for (const [scan, el] of Object.entries(this.arrows)) el.classList.toggle('down', lit.has(Number(scan)));
    this.setPad(sector === undefined ? [] : this.plan.press[sector]);
  }

  /** Releases the keys no longer wanted, then presses the new ones in order; a key held in both stays down untouched. */
  private setPad(keys: number[]): void {
    const want = new Set(keys);
    for (const s of [...this.padDown])
      if (!want.has(s)) {
        this.padDown.delete(s);
        this.keyboard.inject(s, false);
      }
    for (const s of keys)
      if (!this.padDown.has(s)) {
        this.padDown.add(s);
        this.keyboard.inject(s, true);
      }
  }

  /** A key's button. `named`: the action buttons show the game's name for the key (actionLabels.ts); the fixed row keeps the key's name and only says the name aloud. */
  private button(scan: number, label: string, named = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    const l = actionLabel(label, scanName(scan), this.names.get(scan));
    if (named && l.key) {
      const main = document.createElement('span');
      main.className = 'gm-act-name';
      main.textContent = l.main;
      const key = document.createElement('span');
      key.className = 'gm-act-key';
      key.textContent = `(${l.key})`;
      // (a space between, so the visible text reads "Throw a star (Enter)", which the aria-label repeats exactly)
      b.append(main, ' ', key);
    } else b.textContent = named ? l.main : label;
    b.setAttribute('aria-label', named ? l.aria : l.plainAria);
    const down = (e: PointerEvent) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      b.classList.add('down');
      this.keyboard.inject(scan, true);
    };
    const up = (e: Event) => {
      e.preventDefault();
      if (!b.classList.contains('down')) return;
      b.classList.remove('down');
      this.keyboard.inject(scan, false);
    };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    return b;
  }

  /** Matches the pad to the character's sequences, and shows a button for each key it uses that the pad doesn't cover. */
  setSequences(sequences: readonly Sequence[]): void {
    if (sequences !== this.planFor) {
      this.planFor = sequences;
      this.plan = padPlan(sequences);
      // a thumb held through a change of character now sends the new character's keys
      if (this.sector !== undefined) this.setPad(this.plan.press[this.sector]);
    }
    const list = actionScans(sequences, this.plan.covered);
    if (list.join(',') !== this.keys.join(',')) {
      this.page = 0;
      this.max = this.fitMax();
    }
    this.keys = list;
    this.drawActions();
  }

  /**
   * How many action buttons fit at once. Sideways, the buttons sit two to a row in the corner
   * and only the rows below whatever covers their column from above (the system keys, the
   * player's toolbar) are free: a short player (a phone's recording dialog) pages its buttons
   * instead of putting them under those keys. Upright, player.css keeps room for all of them.
   */
  private fitMax(): number {
    const host = this.el.parentElement;
    if (!host?.classList.contains('touch-landscape')) return MAX_ACTIONS;
    const box = this.actions.getBoundingClientRect();
    if (!box.bottom) return MAX_ACTIONS; // (not laid out)
    const left = box.right - (ACTION * 2 + ACTION_GAP);
    let top = host.getBoundingClientRect().top;
    for (const el of [this.el.querySelector('.gm-sys'), host.querySelector(':scope > .gm-corner')]) {
      const r = el?.getBoundingClientRect();
      if (r?.height && r.left < box.right && r.right > left) top = Math.max(top, r.bottom);
    }
    // (rows of buttons with a gap between them, and a gap under the keys above)
    const rows = Math.floor((box.bottom - top) / (ACTION + ACTION_GAP));
    return Math.min(MAX_ACTIONS, Math.max(2, rows * 2));
  }

  /** The current page of buttons (see actionPages), and a More button that turns the page when there are several. */
  private drawActions(): void {
    const pages = actionPages(this.keys, this.max);
    if (this.page >= pages.length) this.page = 0;
    const sig = `${this.keys.join(',')}@${this.page}/${this.max}`;
    if (sig === this.shown) return;
    this.shown = sig;
    // (a held button lets go of its key before it goes)
    this.actions.querySelectorAll('button.down').forEach((b) => b.dispatchEvent(new Event('pointercancel')));
    const buttons = pages[this.page].map((s) => this.button(s, touchLabel(s), true));
    if (pages.length > 1) buttons.push(this.more(this.page + 1, pages.length));
    this.actions.replaceChildren(...buttons);
    this.actions.dataset.count = String(buttons.length);
    for (const b of buttons) this.fitName(b);
  }

  /** A game's name for a key that is still too wide for its round button (a wide word, a wide font) gives way to the key's name; the aria-label keeps the full name. */
  private fitName(b: HTMLButtonElement): void {
    const name = b.querySelector('.gm-act-name');
    const key = b.querySelector('.gm-act-key');
    if (!name || !key || name.scrollWidth <= name.clientWidth) return;
    const short = key.textContent.slice(1, -1);
    b.textContent = short;
    b.setAttribute('aria-label', `${short}, ${name.textContent}`);
  }

  /** The button that turns to the next page of action buttons; it presses no key. */
  private more(at: number, of: number): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gm-more';
    b.textContent = `More ${at}/${of}`;
    b.setAttribute('aria-label', `More ${at}/${of}, more buttons`);
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // the game keeps the focus
    b.addEventListener('click', () => {
      this.page += 1;
      this.drawActions();
      this.actions.querySelector<HTMLElement>('.gm-more')?.focus({ preventScroll: true });
    });
    return b;
  }
}

export { wantsTouchControls } from './touchWanted';
