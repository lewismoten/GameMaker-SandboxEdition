// "Run like a…" in the player's corner: modern computer, 486, 386, 286 or an IBM PS/1. A DOS game cannot change the
// CPU, so the player does it from outside: it charges each pass of the game loop what the old
// machine would have taken (engine/slowPc.ts), including the freeze while a .voc is read from
// disk and the black screen while a level's files are read. The game's files and rules are untouched; modern computer (the default) charges nothing.
import './speedPick.css';
import { costsFor, SPEED_CHOICES, type SpeedChoice } from '@lewismoten/gamemaker-sandbox-engine/engine/slowPc';
import type { SpeedSetting } from '@lewismoten/gamemaker-sandbox-engine/engine/scene';

const LABELS: Record<SpeedChoice, string> = {
  today: 'modern computer',
  '486': '486 (66 MHz)',
  '386': '386 (33 MHz)',
  '286': '286 (12 MHz)',
  ps1: 'IBM PS/1 Model 2011 (286, 10 MHz, 1 MB)',
};

/** Adds the control to the corner; `speed` is the object the running game reads every tick. */
export function speedPick(corner: HTMLElement, speed: SpeedSetting): HTMLSelectElement {
  const label = document.createElement('label');
  label.className = 'gm-speed';
  label.title = 'Slow the game the way an old PC would: the picture, walking, monsters, and the pauses while a sound or a level loads from disk (estimates)';
  const select = document.createElement('select');
  for (const c of SPEED_CHOICES) select.append(Object.assign(document.createElement('option'), { value: c, textContent: LABELS[c] }));
  const initial = speed.slowPc;
  const preset = SPEED_CHOICES.find((choice) => {
    const costs = costsFor(choice);
    if (!costs || !initial) return costs === initial;
    return (Object.keys({ ...costs, ...initial }) as (keyof typeof costs)[]).every((key) => costs[key] === initial[key]);
  });
  if (!preset) select.append(new Option('Custom speed', 'custom'));
  select.value = preset ?? 'custom';
  select.addEventListener('change', () => {
    speed.slowPc = select.value === 'custom' ? initial : costsFor(select.value as SpeedChoice);
  });
  label.append('Run like a ', select);
  corner.prepend(label);
  return select;
}

/**
 * Meta (Cmd or Windows key) + F6 switches between gameplay and the toolbar while plain Tab stays a DOS key. Shift, Ctrl and Alt are DOS keys the engine would
 * hand to a pending key wait, so the shortcut uses Meta, which the engine ignores. The
 * toolbar is the corner plus the on-screen keys panel (screenKeys.ts), which sits in the
 * container outside the corner and stops key events itself, so the shortcut is heard on the
 * container in the capture phase, before either can swallow it.
 */
export function toolbarKeyboard(
  container: HTMLElement,
  canvas: HTMLCanvasElement,
  corner: HTMLElement,
  picker: HTMLSelectElement,
  releaseKeys: () => void,
): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const hint = 'Cmd or Windows key + F6 switches between the game and toolbar';
  canvas.title = hint;
  canvas.setAttribute('aria-description', hint);
  const inToolbar = (t: Element) => corner.contains(t) || t.closest('.gm-osk') !== null;
  // True from the shortcut's first keydown until F6 comes up. Releasing Meta first leaves the next
  // auto-repeat F6 aimed at the now-focused canvas without metaKey, which would reach the engine.
  let ownF6 = false;
  window.addEventListener('blur', () => (ownF6 = false), { signal });
  container.addEventListener(
    'keyup',
    (e) => {
      if (e.key !== 'F6' || !ownF6) return;
      ownF6 = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true, signal },
  );
  container.addEventListener(
    'keydown',
    (e) => {
      // A fresh F6 press means the shortcut's F6 came up, even when its keyup was lost (macOS
      // drops keyups of keys released while Cmd is held); otherwise its keyup would be swallowed.
      if (e.key === 'F6' && !e.repeat) ownF6 = false;
      if (e.key === 'F6' && ownF6 && e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key !== 'F6' || !e.metaKey || e.shiftKey || e.altKey || e.ctrlKey) return;
      const t = e.target;
      const fromGame = t === canvas;
      if (!fromGame && !(t instanceof Element && inToolbar(t))) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) {
        ownF6 = true;
        (fromGame ? picker : canvas).focus();
      }
    },
    { capture: true, signal },
  );
  corner.addEventListener('focusin', releaseKeys, { signal });
  // Keep native Tab navigation and button activation, including Space on keyup.
  for (const type of ['keydown', 'keyup']) corner.addEventListener(type, (e) => e.stopPropagation(), { signal });
  return () => controller.abort();
}
