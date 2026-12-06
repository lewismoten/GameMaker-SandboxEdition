// On-screen red filter, pointer lens and draggable film; hidden artwork stays in redFilm.ts.
// Extracted by OpenAI Codex.
import { h } from '../../editor/core/ui';
import { RED_VIEW_GAIN } from './redFilmColors';

/**
 * How the red film is shown on screen: an SVG filter for `backdrop-filter` that keeps only the
 * red channel and stretches its light end, the way an eye looking through red film soon sees
 * the red as white and anything a little darker as dark. (Where it isn't supported the film
 * just multiplies by red.)
 */
const RED_VIEW_ID = 'rf-red-view';

export function ensureRedView(): void {
  if (document.getElementById(RED_VIEW_ID)) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  const filter = document.createElementNS(ns, 'filter');
  filter.id = RED_VIEW_ID;
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  const m = document.createElementNS(ns, 'feColorMatrix');
  m.setAttribute('type', 'matrix');
  m.setAttribute('values', `${RED_VIEW_GAIN} 0 0 0 ${1 - RED_VIEW_GAIN}  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0`);
  filter.append(m);
  svg.append(filter);
  document.body.append(svg);
}

/**
 * A circle of red film that follows the pointer over a page with hidden answers, like
 * holding the hint book's red lens up to it.
 */
export class RedLens {
  private el = h('div', { class: 'rf-lens', hidden: true, 'aria-hidden': 'true' });

  mount(parent: HTMLElement): void {
    ensureRedView();
    parent.append(this.el);
  }

  /** Follows the pointer over `area` while `active()` says this page has answers to hide. */
  follow(area: HTMLElement, active: () => boolean): void {
    const move = (e: PointerEvent) => {
      const over = active() && (e.target as Element | null)?.closest?.('.pp-sheet');
      if (!over) return this.hide();
      this.el.hidden = false;
      this.el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerdown', move);
    area.addEventListener('pointerleave', () => this.hide());
    area.addEventListener('scroll', () => this.hide(), { passive: true });
  }

  hide(): void {
    this.el.hidden = true;
  }
}

/** The draggable red cellophane. */
export class RedFilm {
  private readonly el: HTMLElement;
  private readonly caption?: HTMLElement;
  private x = 0;
  private y = 0;

  /** `el`: a different thing to drag as the film (Final Curtain's spyglass, spyglass.ts); it brings its own red lens. */
  constructor(el?: HTMLElement) {
    this.el = el ?? h('div', { class: 'rf-film', hidden: true, role: 'img', 'aria-label': 'Red film (drag it over the answers)' });
    this.el.tabIndex = 0;
    this.el.setAttribute('aria-description', 'Use the arrow keys to move the film.');
    this.el.addEventListener('keydown', (event) => {
      const step = 24;
      switch (event.key) {
        case 'ArrowRight':
          this.place(this.x + step, this.y);
          break;
        case 'ArrowLeft':
          this.place(this.x - step, this.y);
          break;
        case 'ArrowUp':
          this.place(this.x, this.y - step);
          break;
        case 'ArrowDown':
          this.place(this.x, this.y + step);
          break;
        default:
          return;
      }
      event.preventDefault();
      event.stopPropagation();
    });
    // Keep the caption above the sheet so the multiply blend affects only the film.
    if (!el) this.caption = h('div', { class: 'rf-film-caption', 'aria-hidden': 'true' }, h('span', { class: 'rf-film-label' }, 'RED FILM · drag me'));
    let start: { px: number; py: number; x: number; y: number } | undefined;
    this.el.addEventListener('pointerdown', (e) => {
      start = { px: e.clientX, py: e.clientY, x: this.x, y: this.y };
      this.el.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    this.el.addEventListener('pointermove', (e) => {
      if (!start) return;
      this.place(start.x + e.clientX - start.px, start.y + e.clientY - start.py);
    });
    const end = () => (start = undefined);
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
  }

  mount(parent: HTMLElement): void {
    ensureRedView();
    parent.append(this.el);
    if (this.caption) parent.append(this.caption);
  }

  private place(x: number, y: number, minY = 0): void {
    const w = this.el.offsetWidth || 300;
    const hh = this.el.offsetHeight || 180;
    this.x = Math.max(-w / 2, Math.min(window.innerWidth - w / 2, x));
    this.y = Math.max(minY, Math.min(window.innerHeight - 40, y));
    this.el.style.transform = `translate(${this.x}px, ${this.y}px) rotate(-2deg)`;
    if (this.caption) this.caption.style.transform = this.el.style.transform;
    void hh;
  }

  /** Align the center of a part of the film with a print, including the film's rotation. */
  align(part: Element, target: Element): void {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const from = part.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    this.place(
      this.x + to.left - from.left + (to.width - from.width) / 2,
      this.y + to.top - from.top + (to.height - from.height) / 2,
      -this.el.offsetWidth / 2,
    );
  }

  ownsArrow(event: KeyboardEvent): boolean {
    return event.target === this.el && event.key.startsWith('Arrow');
  }

  toggle(): void {
    if (this.el.hidden) {
      this.show();
      this.el.focus();
    } else this.hide();
  }

  show(): void {
    this.el.parentElement?.classList.add('rf-revealing');
    this.el.hidden = false;
    const w = this.el.offsetWidth;
    this.place((window.innerWidth - w) / 2, window.innerHeight * 0.35);
  }

  hide(): void {
    this.el.parentElement?.classList.remove('rf-revealing');
    this.el.hidden = true;
  }

  /** The film lies over `target`, centered on it (the guided tour lays it over an answer). */
  over(target: Element): void {
    if (this.el.hidden) this.show();
    const r = target.getBoundingClientRect();
    this.place(r.left + r.width / 2 - this.el.offsetWidth / 2, r.top + r.height / 2 - this.el.offsetHeight / 2);
  }
}
