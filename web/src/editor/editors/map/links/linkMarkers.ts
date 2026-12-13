// The map editor's link markers: a button on the map for every way in (where one of the
// integrator's links lands the hero on this map) and every exit (where touching a block follows
// a link out). Drag one, or nudge it with the arrow keys, to move its block; click it, or press
// Enter, for its details (linkPopover.ts, loaded when first opened). Every change is a change to
// the .gam through Project.saveGame, the integrator's own way, and the map editor's Undo takes
// it back (map.ts keeps the .gam's bytes in that step).
import './linkMarkers.css';
import { h, modal, toast } from '../../../core/ui';
import type { Project } from '../../../core/project';
import type { Game, Point } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { addLink, clampCell, nextScene, setFrom, setTo } from '../../integrator/linkEdits';
import { entranceConflict, freeBlock } from '../../integrator/linkConflicts';
import { levelShot } from '../../integrator/integratorArt';
import { exitsOf, waysInto } from '../../integrator/linkSpots';
import { nativeCell } from '../mapWrap';
import { cellAtPoint, mapMarkers, markerBox, markerGroups, nearBlock, nudge, stackIndex, type Marker, type MarkerGroup } from './markerMath';

interface MarkersHost {
  project: Project;
  /** The scenes that play this map. */
  scenes: readonly number[];
  /** What the markers sit over: the map canvas, in its positioned wrapper. */
  canvas: HTMLCanvasElement;
  /** A block's size on screen now. */
  block(): number;
  /** Optional viewport projection and inverse, including maps repeated across an edge. */
  readonly wrapped: boolean;
  point?(at: Point): Point;
  cell?(event: PointerEvent): Point;
  /** Called just before a link changes: the map editor keeps an Undo step (map and .gam). */
  remember(): void;
  /** The links changed: redraw the map's squares under the markers. */
  redraw(): void;
}

/** What the popover needs to change links (linkPopover.ts). */
export interface LinkEditor {
  project: Project;
  scenes: readonly number[];
  /** Changes the .gam as one Undo step (steps with the same key in quick succession join). */
  edit(key: string, fn: (game: Game) => void | boolean | number): boolean;
  readonly locked: boolean;
}

/** How long apart two changes with the same key may come and still be one Undo step. */
const JOIN_MS = 700;

export function linkMarkers(host: MarkersHost) {
  const { project } = host;
  const locked = !!project.readOnly;
  const layer = h('div', { class: 'lk-layer' });
  host.canvas.parentElement?.append(layer);
  const els = new Map<string, HTMLButtonElement>();
  let marks: Marker[] = [];
  let shown = true;
  let last = { key: '', at: 0 };
  let popover: { close(): void; refresh(): void } | undefined;
  /** The exit "Add an exit" just made, which the next tap on the map places. */
  let placing: string | undefined;

  const editor: LinkEditor = {
    project,
    scenes: host.scenes,
    locked,
    edit(key, fn) {
      if (locked) return false;
      const game = structuredClone(project.game());
      const result = fn(game);
      if (result === false || (typeof result === 'number' && result < 0)) {
        toast('Choose a free block or another scene: entrances and exits cannot overlap, and each exit needs its own block.', 'error');
        render();
        popover?.refresh();
        return false;
      }
      const now = Date.now();
      if (key !== last.key || now - last.at > JOIN_MS) host.remember();
      last = { key, at: now };
      project.saveGame(game);
      return true;
    },
  };

  const place = (el: HTMLElement, at: Point, stack: number) => {
    const block = host.block();
    const b = markerBox(host.point?.(at) ?? at, block, stack);
    el.style.setProperty('--lk-block', `${block}px`);
    Object.assign(el.style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.size}px`, height: `${b.size}px` });
    el.style.setProperty('--lk-size', `${b.size}px`);
  };

  /** Moves a marker's block: a way in's To, an exit's From. */
  const moveTo = (m: Marker, at: Point) =>
    editor.edit(`move:${m.key}`, (g) => (m.kind === 'in' ? setTo(g, m.way.from, m.way.link, at) : setFrom(g, m.exit.scene, m.exit.link, at)));

  const groupNow = new Map<string, MarkerGroup>();

  function render(): void {
    marks = shown ? mapMarkers(project.game(), host.scenes) : [];
    const groups = markerGroups(marks);
    const grouped = new Set(groups.filter((group) => group.markers.length > 1).flatMap((group) => group.markers.map((marker) => marker.key)));
    const keep = new Set([
      ...marks.filter((m) => !grouped.has(m.key)).map((m) => m.key),
      ...groups.filter((group) => group.markers.length > 1).map((group) => group.key),
    ]);
    for (const [k, el] of els)
      if (!keep.has(k)) {
        el.remove();
        els.delete(k);
      }
    marks.forEach((m, i) => {
      if (grouped.has(m.key)) return;
      let el = els.get(m.key);
      if (!el) {
        el = button(m.key);
        els.set(m.key, el);
        layer.append(el);
      }
      const won = m.kind === 'out' && m.exit.ending === 'won';
      el.className = `lk-mark lk-${m.kind}${m.kind === 'in' && m.start ? ' lk-start' : ''}${won ? ' lk-won' : ''}${
        m.kind === 'out' && m.exit.shadowedBy !== undefined ? ' lk-hidden' : ''
      }`;
      el.textContent = m.kind === 'in' ? (m.start ? '★' : '↘') : won ? '⚑' : '↗';
      el.setAttribute('aria-label', m.label);
      el.title = `${m.label}${locked ? '' : '. Drag or use the arrow keys to move it'}; click or Enter for details`;
      place(el, m.at, stackIndex(marks, i));
    });
    for (const group of groups) {
      if (group.markers.length < 2) continue;
      let el = els.get(group.key);
      if (!el) {
        el = groupButton(group);
        els.set(group.key, el);
        layer.append(el);
      }
      groupNow.set(group.key, group);
      const ins = group.kind === 'in';
      const count = group.distinct;
      el.className = `lk-mark lk-${group.kind} lk-group${group.markers.some((marker) => marker.kind === 'in' && marker.start) ? ' lk-start' : ''}`;
      el.textContent = `${ins ? '↘' : '↗'}${count}`;
      const names = group.markers.map((marker) => marker.label.replace(/, at .*/, '')).join('; ');
      const what = ins ? 'ways in' : 'exits';
      el.setAttribute('aria-label', `${count} ${what} at ${group.at.x},${group.at.y}: ${names}. Press for the list.`);
      el.title = `${count} ${what} at ${group.at.x},${group.at.y}: ${names}; click to choose one`;
      place(el, group.at, 0);
    }
    popover?.refresh();
  }

  /** One marker's button; it finds its marker by key each time (the links change under it). */
  function button(key: string): HTMLButtonElement {
    const el = h('button', { type: 'button', class: 'lk-mark' });
    const mark = () => marks.find((m) => m.key === key);
    el.addEventListener('pointerdown', (e) => {
      const m = mark();
      if (!m || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      const from = m.at;
      let to = from;
      const move = (ev: PointerEvent) => {
        if (locked) return;
        to = host.cell?.(ev) ?? cellAtPoint(ev.clientX, ev.clientY, host.canvas.getBoundingClientRect());
        place(el, to, 0);
        el.classList.toggle('lk-dragging', to.x !== from.x || to.y !== from.y);
      };
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.classList.remove('lk-dragging');
        if (to.x !== from.x || to.y !== from.y) moveTo(m, to);
        else void open(key, el);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
    el.addEventListener('keydown', (e) => {
      const m = mark();
      if (!m) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        void open(key, el);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const at = nudge(m.at, e.key, e.shiftKey, host.wrapped);
      if (!at && !e.key.startsWith('Arrow')) return;
      // arrows move the marker, never scroll the map under it
      e.preventDefault();
      e.stopPropagation();
      if (at && !locked) moveTo(m, at);
    });
    return el;
  }

  /** A shared arrival marker names every link and lets the player choose the one to edit. */
  function groupButton(first: MarkerGroup): HTMLButtonElement {
    const el = h('button', { type: 'button', class: `lk-mark lk-${first.kind} lk-group` });
    el.addEventListener('click', () => {
      const group = groupNow.get(first.key) ?? first;
      const game = project.game();
      void modal(group.kind === 'in' ? 'Ways in at this block' : 'Exits on this block', (close) =>
        h(
          'div',
          { class: 'stack' },
          h(
            'p',
            { class: 'meta' },
            group.kind === 'in'
              ? `${group.markers.length} links arrive at ${group.at.x}, ${group.at.y}. Choose one to see or move its source and destination.`
              : `${group.markers.length} exits leave from ${group.at.x}, ${group.at.y}. Choose one to see or move it.`,
          ),
          ...group.markers.map((marker) =>
            (() => {
              const [scene, index] = marker.kind === 'in' ? [marker.way.from, marker.way.link] : [marker.exit.scene, marker.exit.link];
              const link = game.scenes[scene].links[index];
              const preview = levelShot(project.files, game.scenes[scene], link.from, 5, 3);
              if (preview) {
                preview.className = 'pixel';
                preview.setAttribute('aria-hidden', 'true');
                preview.style.cssText = 'width:100px;height:60px;object-fit:contain';
              }
              return h(
                'button',
                {
                  type: 'button',
                  onclick: () => {
                    close(undefined);
                    void open(marker.key, el);
                  },
                },
                preview ?? null,
                h('span', null, marker.kind === 'in' && marker.start ? '★ Start: ' : '', marker.label.replace(/, at .*/, '')),
              );
            })(),
          ),
        ),
      );
    });
    return el;
  }

  async function open(key: string, anchor: HTMLElement): Promise<void> {
    popover?.close();
    const { linkPopover } = await import('./linkPopover');
    const p = linkPopover(editor, key, {
      find: (k) => marks.find((m) => m.key === k),
      anchor: (k) => els.get(k) ?? anchor,
      closed: () => {
        if (popover === p) popover = undefined;
      },
    });
    popover = p;
  }

  const off = project.onChange((name) => {
    if (name !== project.gam) return;
    render();
    host.redraw();
  });

  return {
    render,
    /** Shows or hides the markers. */
    setShown(on: boolean): void {
      shown = on;
      layer.hidden = !on;
      if (!on) popover?.close();
      render();
    },
    /** Adds an exit at `at` from the map's first scene to the next level (else Game won), and puts the keyboard on it; returns its key, kept for placeExit. */
    addExit(at: Point): string | undefined {
      placing = undefined;
      const scene = host.scenes[0];
      if (scene === undefined) return void toast('No scene plays this map yet: add it to a level in the integrator first.', 'error');
      const game = project.game();
      const sceneTo = nextScene(game, scene);
      const arrivals = waysInto(game, host.scenes).map((way) => nativeCell(way.at));
      const exits = exitsOf(game, [scene]);
      const center = clampCell(at);
      const from = freeBlock(
        center,
        (p) => arrivals.some((arrival) => nearBlock(arrival, p, 2)) || exits.some((e) => e.at.x === p.x && e.at.y === p.y),
        center,
      );
      const preferred = clampCell(waysInto(game, [sceneTo])[0]?.at ?? { x: 50, y: 50 });
      const to = freeBlock(preferred, (p) => entranceConflict(game, sceneTo, p), preferred);
      const add = (g: Game) => (from && to ? addLink(g, scene, sceneTo, from, to) : -1);
      if (add(structuredClone(project.game())) < 0)
        return void toast('Choose a free exit block and arrival block. A scene can have at most 20 exits.', 'error');
      let link = -1;
      if (!editor.edit(`add:${Date.now()}`, (g) => (link = add(g)))) return;
      const key = `out:${scene}:${link}`;
      placing = key;
      const el = els.get(key);
      el?.focus();
      if (el) void open(key, el);
      return key;
    },
    /** Moves the exit addExit just made to `at` (the tap after "Add an exit"); false when there is none. */
    placeExit(at: Point): boolean {
      const m = marks.find((x) => x.key === placing);
      placing = undefined;
      return !!m && moveTo(m, at);
    },
    /** Whether the map has an exit to move. */
    hasExit: () => marks.some((m) => m.kind === 'out'),
    /** Moves the first exit's block to `at` (the long-press menu's "Use as the exit's place"). */
    moveExit(at: Point): void {
      const m = marks.find((x) => x.kind === 'out');
      if (m) moveTo(m, at);
    },
    dispose(): void {
      off();
      popover?.close();
      layer.remove();
    },
  };
}
