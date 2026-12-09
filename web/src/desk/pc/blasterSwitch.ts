// The Sound Boaster switch changes the desk PC's remembered card state and its active
// player's FM/digital output immediately. PC-speaker effects and game progress continue.
import './blasterSwitch.css';
import { h } from '../../editor/core/ui';
import { setSoundBlaster, soundBlaster, SOUND_CARD_CHANGED } from '../../retro/computer/soundBlaster';
import { unlockAchievement } from '../../achievements';
import { deskLifetime } from '../lifetime';

/** What the switch needs from the desk PC. */
export interface BlasterPc {
  /** A game is playing on the monitor. */
  gamePlaying(): boolean;
  /** Changes the current player’s card without replacing its session. */
  setSoundCard(on: boolean): void;
}

/** How long the note stays up (ms) unless the pointer or focus is on it. */
const NOTE_MS = 6000;

function showSwitch(el: HTMLElement): void {
  const on = soundBlaster();
  el.setAttribute('aria-checked', String(on));
  el.dataset.on = String(on);
  el.title = on ? 'Sound Boaster on: music and digital sound. Click to switch it off.' : 'Sound Boaster off: PC speaker only. Click to switch it on.';
}
// One listener for all present controls; no detached switch is retained between desk visits.
if (typeof window !== 'undefined') window.addEventListener(SOUND_CARD_CHANGED, () => document.querySelectorAll<HTMLElement>('.sb-switch').forEach(showSwitch));

export function blasterSwitch(pc?: BlasterPc, compact = false): HTMLElement {
  const el = h(
    'button',
    { class: `sb-switch${compact ? ' sb-mobile-switch' : ''}`, type: 'button', role: 'switch', 'aria-label': 'Sound Boaster card' },
    compact ? h('span', null, 'Sound Boaster') : h('span', { class: 'sb-print', 'aria-hidden': 'true' }, 'SOUND', h('br'), 'BOASTER'),
    h('span', { class: 'sb-track', 'aria-hidden': 'true' }, h('span', { class: 'sb-knob' })),
  );
  const note = blasterNote(el);
  el.addEventListener('click', () => {
    const on = !soundBlaster();
    setSoundBlaster(on);
    if (!on) unlockAchievement('desk-soundcard');
    showSwitch(el);
    pc?.setSoundCard(on);
    const playing = pc?.gamePlaying() ?? false;
    note.open(
      `${on ? 'Sound Boaster on: music and digital sound.' : 'Sound Boaster off: sounds play on the PC speaker, with no music.'}${playing ? ' The game keeps running.' : ''}`,
    );
  });
  // Tab from the switch goes to the note's buttons while it is up (it lives outside the scaled desk)
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey && note.focusFirst()) e.preventDefault();
  });
  showSwitch(el);
  return el;
}

/**
 * The note over the speaker after flipping the switch says what changed. It goes away after NOTE_MS,
 * but waits while the pointer is over it or a key is on one of its buttons. It is announced
 * (aria-live) but never takes the focus: Tab from the switch reaches it, Esc closes it.
 */
function blasterNote(sw: HTMLElement): { open(text: string): void; focusFirst(): boolean } {
  const live = h('div', { class: 'sb-note-live', role: 'status', 'aria-live': 'polite' });
  const text = h('p', { class: 'sb-note-text' });
  const closeBtn = h('button', { type: 'button', class: 'sb-note-close', 'aria-label': 'Close', title: 'Close (Esc)' }, '×');
  const panel = h(
    'div',
    { class: `sb-note${sw.classList.contains('sb-mobile-switch') ? ' sb-note-mobile' : ''}`, role: 'region', 'aria-label': 'Sound Boaster', hidden: true },
    text,
    h('div', { class: 'sb-note-buttons' }, closeBtn),
  );
  let timer: number | undefined;
  let held = 0; // pointer over it (1) and/or focus inside it (2)

  const stopTimer = () => (clearTimeout(timer), (timer = undefined));
  const startTimer = () => {
    stopTimer();
    if (!panel.hidden && !held) timer = window.setTimeout(close, NOTE_MS);
  };
  function close(): void {
    stopTimer();
    const hadFocus = panel.contains(document.activeElement);
    panel.hidden = true;
    held = 0;
    live.textContent = '';
    if (hadFocus) sw.focus();
  }
  const place = () => {
    // above the switch, in the window's own pixels (the desk itself is scaled to fit)
    const r = sw.getBoundingClientRect();
    const w = panel.offsetWidth;
    const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    panel.style.left = `${x}px`;
    panel.style.bottom = `${Math.max(8, window.innerHeight - r.top + 10)}px`;
  };

  panel.addEventListener('pointerenter', () => ((held |= 1), stopTimer()));
  panel.addEventListener('pointerleave', () => ((held &= ~1), startTimer()));
  panel.addEventListener('focusin', () => ((held |= 2), stopTimer()));
  panel.addEventListener('focusout', (e) => {
    if (panel.contains(e.relatedTarget as Node | null)) return;
    held &= ~2;
    startTimer();
  });
  // Enter or Space on its buttons must not also reach the game as itself
  panel.addEventListener('keyup', (e) => e.stopPropagation());
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      sw.focus();
    } else if (e.key === 'Tab') {
      // back to the switch past either end, as if the note sat right after it
      const items = [...panel.querySelectorAll<HTMLButtonElement>('button:not([hidden])')];
      const out = e.shiftKey ? document.activeElement === items[0] : document.activeElement === items[items.length - 1];
      if (!out) return;
      e.preventDefault();
      if (e.shiftKey) sw.focus();
      else nextAfter(sw)?.focus();
    }
  });
  closeBtn.addEventListener('click', () => {
    close();
    sw.focus();
  });
  window.addEventListener(
    'resize',
    () => {
      if (panel.hidden) return;
      const mobile = window.matchMedia('(max-width: 960px)').matches;
      if (mobile !== sw.classList.contains('sb-mobile-switch')) {
        // The outgoing layout's note must not outlive its switch or retain keyboard focus.
        close();
        document.querySelector<HTMLElement>(mobile ? '.sb-mobile-switch' : '.sb-switch:not(.sb-mobile-switch)')?.focus();
      } else place();
    },
    { signal: deskLifetime() },
  );
  // the panel waits on the page's body once opened: it goes with this desk
  deskLifetime().addEventListener('abort', () => (panel.remove(), live.remove()));

  return {
    open(message) {
      if (!panel.isConnected) {
        // The phone note takes its own space after the switch, clear of both keyboards.
        if (sw.classList.contains('sb-mobile-switch')) sw.after(panel);
        else document.body.append(panel);
        document.body.append(live);
      }
      text.textContent = message;
      panel.hidden = false;
      place();
      // say it again even when the words haven't changed (flipped off and on)
      live.textContent = '';
      requestAnimationFrame(() => (live.textContent = text.textContent));
      startTimer();
    },
    focusFirst() {
      if (panel.hidden) return false;
      panel.querySelector<HTMLButtonElement>('button:not([hidden])')?.focus();
      return true;
    },
  };
}

/** The next thing Tab reaches after el in the page, skipping the note. */
function nextAfter(el: HTMLElement): HTMLElement | undefined {
  const all = [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')].filter(
    (x) => x.tabIndex >= 0 && !x.closest('.sb-note, [hidden], [inert]') && !(x as HTMLButtonElement).disabled && x.getClientRects().length > 0,
  );
  return all[all.indexOf(el) + 1];
}
