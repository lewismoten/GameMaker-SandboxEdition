// The magazine in hand: pages shown two at a time like an open magazine (one at a time on a
// narrow screen, where the page lets its text run long instead of shrinking it), turned with
// the arrows, the keys or a swipe of the contents menu; a Zoom to read one page at full width;
// and printing a page, a spread or the whole issue on letter paper. Every page is laid out at
// one size, a letter sheet at 96 CSS pixels to the inch, and scaled whole to fit the window,
// so its lines break the same at any window size and in print. Scroll (readView.ts) stacks
// every page in one column instead, drawn as they near the view (scrollPages.ts). Its links open the site's
// games, boxes and pages (goRun.ts). On the web it fills the page at #/magazine; on the desk
// it opens over the desk (openMagazine).
import './mag.css';
import { h } from '../../editor/core/ui';
import { fetchArchive } from '../../project/archiveWait';
import type { CatalogEntry } from '../../project/files';
import { setHashParams } from '../../urlState';
import { spreadAt, stepSpread } from '../printables/imposition';
import { buildIssue } from './issue';
import { magContext, magGames } from './games';
import { ISSUES, MAG, type MagIssue } from './masthead';
import { renderPage, type RenderEnv } from './render';
import { runGo, type DeskHooks } from './goRun';
import type { Where } from './go';
import type { Issue, PlacedPage } from './types';
import { tally, unlockAchievement } from '../../achievements';
import { readView, viewToggle } from '../readView';
import { percentOf, pinchZoom, readSize, sizeControl, widthAt, zoomKey, type ReadSize } from '../readSize';
import { scrollPages, type ScrollPages } from '../scrollPages';
import { epubControl } from '../epub/save';
import { titleAfterPrint, titleForPrint } from '../printTitle';

interface Loaded {
  issue: Issue;
  entries: Map<string, CatalogEntry>;
}

const loading = new Map<1 | 2, Promise<Loaded>>();

/**
 * The issue, from the games catalog as the site serves it (games/index.json, which never lists
 * a secret game; games.ts drops any an older dev server still lists).
 */
function loadIssue(which: 1 | 2): Promise<Loaded> {
  const have = loading.get(which);
  if (have) return have;
  const made = fetchArchive('./games/index.json')
    .then((r) => (r.ok ? (r.json() as Promise<CatalogEntry[]>) : []))
    .catch(() => [] as CatalogEntry[])
    .then(async (list) => {
      const games = magGames(list);
      const listed = new Set(games.map((g) => g.id));
      return { issue: await buildIssue(magContext(games, ISSUES[which])), entries: new Map(list.filter((e) => listed.has(e.id)).map((e) => [e.id, e])) };
    });
  made.catch(() => loading.delete(which));
  loading.set(which, made);
  return made;
}

export interface MagazineOptions {
  where: Where;
  /** The page to open at: its id (go:mag) or its number. */
  start?: string;
  /** Which issue (masthead.ts ISSUES; No. 2, the one on the desk, by default). */
  issue?: 1 | 2;
  desk?: DeskHooks;
  /** Opened over the page: a Close button and Esc call this. */
  onClose?: () => void;
  /** Hears the folios in view each time they change (the desk keeps them in its address). */
  onPages?: (folios: number[]) => void;
  /** Hears which issue is showing (once it has loaded), so the desk can keep it in its address. */
  onIssue?: (mag: MagIssue) => void;
}

/** The size every page is laid out at: 8.5 x 11 inches at 96 CSS pixels to the inch (as printed). */
const PAGE_W = 816;

/** Below this width the magazine shows one page at a time with its text at reading size. */
const NARROW = 640;
/** At least this wide for two pages side by side. */
const TWO = 900;
/** The widest Fit width shows a page in the Scroll view. */
const SCROLL_MOST = 900;

/** Builds the viewer in `host`; returns its dispose. */
export function mountMagazine(host: HTMLElement, o: MagazineOptions): () => void {
  let issue: Issue | undefined;
  let which: 1 | 2 = o.issue ?? 2;
  let entries = new Map<string, CatalogEntry>();
  let at = 0;
  let zoom = false;
  let view = readView();
  const toggle = viewToggle(view, (v) => {
    view = v;
    show();
  });
  // the scrolled pages' size (readSize.ts): Fit width unless this browser chose another
  let size: ReadSize = readSize() ?? 'width';
  let percent = 100;
  const sizes = sizeControl(size, (s) => {
    size = s;
    show();
  });
  const stage = h('div', { class: 'mag-stage', tabindex: 0, role: 'region', 'aria-label': `${MAG.name}, the pages` });
  const counter = h('span', { class: 'mag-counter', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'mag-turn', 'aria-label': 'Previous page', onclick: () => go(-1) }, '◀');
  const next = h('button', { type: 'button', class: 'mag-turn', 'aria-label': 'Next page', onclick: () => go(1) }, '▶');
  const zoomBtn = h(
    'button',
    { type: 'button', class: 'mag-zoom', 'aria-pressed': 'false', title: 'Read one page at full width', onclick: () => setZoom(!zoom) },
    '🔍 Zoom',
  );
  const tocList = h('ul', { class: 'mag-toc-list' });
  const toc = h(
    'details',
    { class: 'mag-toc' },
    h(
      'summary',
      { 'aria-label': 'Contents' },
      h('span', { 'aria-hidden': 'true' }, '☰'),
      h('span', { class: 'mag-wide-only', 'aria-hidden': 'true' }, ' Contents'),
    ),
    h('nav', { 'aria-label': 'Contents' }, tocList),
  );
  const printMenu = h('div', { class: 'mag-print-menu', hidden: true, role: 'menu', 'aria-label': 'Print' });
  const printBtn = h(
    'button',
    { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Print…', onclick: () => togglePrint() },
    h('span', { 'aria-hidden': 'true' }, '🖨'),
    h('span', { class: 'mag-wide-only', 'aria-hidden': 'true' }, ' Print…'),
  );
  const epub = epubControl({ wide: 'mag-wide-only' });
  epub.use({
    file: which === 1 ? 'turbo-button-spring-1993.epub' : 'turbo-button.epub',
    make: async () => {
      const [l, { magazineBook }] = await Promise.all([loadIssue(which), import('../epub/magazineBook')]);
      return magazineBook(l.issue, l.entries, o.where);
    },
  });
  const closeBtn = o.onClose
    ? h(
        'button',
        { type: 'button', 'aria-label': 'Close (Esc)', onclick: () => o.onClose?.() },
        h('span', { 'aria-hidden': 'true' }, 'Close'),
        h('span', { class: 'mag-wide-only', 'aria-hidden': 'true' }, ' (Esc)'),
      )
    : null;
  const root = h(
    'div',
    { class: `mag-viewer where-${o.where}` },
    h(
      'div',
      { class: 'mag-bar' },
      h('strong', { class: 'mag-bar-title' }, MAG.name),
      toc,
      h('span', { class: 'mag-spacer' }),
      prev,
      counter,
      next,
      toggle.el,
      sizes.el,
      zoomBtn,
      epub.el,
      h('div', { class: 'mag-print-wrap' }, printBtn, printMenu),
      closeBtn,
    ),
    stage,
  );
  host.append(root);
  stage.append(h('p', { class: 'mag-loading' }, 'Opening the magazine…'));

  const env: RenderEnv = {
    where: o.where,
    get issue() {
      return which;
    },
    entry: (id) => entries.get(id),
  };
  const narrow = () => stage.clientWidth < NARROW;
  const two = () => view === 'pages' && !zoom && !narrow() && stage.clientWidth >= TWO;
  const pageAt = (key?: string) => {
    if (!issue || !key) return -1;
    const byId = issue.pages.findIndex((pg) => pg.id === key);
    // a number, or a spread's two ("6-7"): the first of them
    const n = /^(\d+)(?:-\d+)?$/.exec(key)?.[1];
    return byId >= 0 ? byId : n ? Math.min(issue.pages.length - 1, Math.max(0, Number(n) - 1)) : -1;
  };

  // ---- Scroll: every page in one column
  let column: (ScrollPages & { flow: boolean; w: number }) | undefined;
  const dropColumn = () => {
    if (!column) return;
    column.dispose();
    column = undefined;
    stage.scrollTop = 0;
  };
  const counterFor = (shown: number[]) => {
    const total = issue!.pages.length;
    const [first, last] = [issue!.pages[shown[0]], issue!.pages[shown.at(-1)!]];
    return narrow()
      ? `${first.folio} / ${total}`
      : first.folio === 1
        ? `Cover · ${total} pages`
        : first.kind === 'back'
          ? 'Back cover'
          : shown.length === 2
            ? `Pages ${first.folio}–${last.folio} of ${total}`
            : `Page ${first.folio} of ${total}`;
  };
  // the page in view (or turned to), as the bar, the contents and the address tell it
  const reading = (shown: number[]) => {
    const total = issue!.pages.length;
    // the achievements are No. 2's (the one on the desk), so saved progress stays
    if (which === 2) {
      for (const i of shown) tally('mag-features', issue!.pages[i].section);
      if (shown.includes(total - 1)) unlockAchievement('mag-back');
    }
    counter.textContent = counterFor(shown);
    prev.disabled = at === 0;
    next.disabled = shown.at(-1) === total - 1;
    for (const li of tocList.querySelectorAll<HTMLElement>('li'))
      li.querySelector('button')?.setAttribute('aria-current', String(shown.some((i) => issue!.pages[i].section === li.dataset.section)));
    const first = issue!.pages[shown[0]];
    if (o.where === 'web') setHashParams({ vol: ISSUES[which].vol, num: ISSUES[which].num, page: first.folio === 1 ? undefined : first.folio }, ['magazine']);
    o.onPages?.(shown.map((i) => issue!.pages[i].folio));
  };
  const scrollWidth = () =>
    widthAt(size, { viewW: stage.clientWidth - (narrow() ? 0 : 24), viewH: stage.clientHeight - 48, natural: PAGE_W, ratio: 11 / 8.5, most: SCROLL_MOST });
  const showScroll = () => {
    const pages = issue!.pages;
    // a phone fitting the width lets each page's text run long at reading size; any other size scales pages whole
    const flow = narrow() && size === 'width';
    const w = scrollWidth();
    sizes.shown((percent = percentOf(w, PAGE_W)));
    root.classList.toggle('flow', flow);
    root.classList.toggle('narrow', flow);
    root.classList.remove('zoomed');
    zoomBtn.hidden = true;
    // a flowing page's height follows its width: drawn afresh when the width changes
    if (column && (column.flow !== flow || (flow && column.w !== w))) dropColumn();
    if (!column) {
      column = Object.assign(
        scrollPages({
          root: stage,
          count: pages.length,
          ratio: () => 11 / 8.5,
          width: scrollWidth,
          fit: (holder, _, pw) => holder.style.setProperty('--s', (pw / PAGE_W).toFixed(4)),
          page: (i) => h('div', { class: 'mag-sheet' }, h('div', { class: 'mag-paper' }, renderPage(pages[i], env).el)),
          label: (i) => (i === 0 ? 'Cover' : pages[i].kind === 'back' ? 'Back cover' : `Page ${pages[i].folio}`),
          showing: (i) => ((at = i), reading([i])),
        }),
        { flow, w },
      );
      column.el.classList.add('mag-column');
      stage.replaceChildren(column.el);
      column.scrollTo(at);
    } else column.resize();
    column.w = w;
    reading([at]);
  };

  const show = () => {
    if (!issue) return;
    toggle.set(view);
    root.classList.toggle('scrolled', view === 'scroll');
    sizes.el.hidden = view !== 'scroll';
    if (view === 'scroll') return showScroll();
    dropColumn();
    zoomBtn.hidden = false;
    const total = issue.pages.length;
    const isTwo = two();
    const shown = spreadAt(at, total, isTwo);
    at = shown[0];
    // a phone's page lets its text run long at reading size; elsewhere a page is scaled whole,
    // to fit the window or (Zoom) its width
    const flow = narrow();
    root.classList.toggle('flow', flow);
    root.classList.toggle('narrow', flow);
    root.classList.toggle('zoomed', zoom && !flow);
    const availW = stage.clientWidth - 24;
    const availH = stage.clientHeight - 24;
    const pw = flow ? availW : zoom ? Math.min(availW, PAGE_W * 1.5) : Math.max(160, Math.min(availW / (isTwo ? 2 : 1), (availH * 8.5) / 11));
    const spread = h('div', {
      class: `mag-spread${shown.length === 1 && isTwo ? (shown[0] === 0 ? ' alone-right' : ' alone-left') : ''}`,
      style: `--pw:${pw}px;--s:${(pw / PAGE_W).toFixed(4)}`,
    });
    for (const i of shown) spread.append(h('div', { class: 'mag-sheet' }, h('div', { class: 'mag-paper' }, renderPage(issue.pages[i], env).el)));
    stage.replaceChildren(spread);
    stage.scrollTop = 0;
    reading(shown);
  };
  const go = (dir: 1 | -1) => {
    if (!issue) return;
    at = stepSpread(at, issue.pages.length, two(), dir);
    if (column) (column.scrollTo(at), reading([at]));
    else show();
  };
  const turnTo = (key: string) => {
    const i = pageAt(key);
    if (i < 0) return;
    at = i;
    if (column) (column.scrollTo(at), reading([at]));
    else show();
    stage.focus({ preventScroll: true });
  };
  const setZoom = (on: boolean) => {
    zoom = on;
    zoomBtn.setAttribute('aria-pressed', String(on));
    show();
  };

  // ---- printing: a page, the spread in view, or the whole issue, a page to a letter sheet
  // the box viewer's and the manual's print rules (paper.css, booklet.css) hide every other part of
  // the page once they have loaded, so the magazine's sheets carry their classes too
  const printRoot = h('div', { class: 'mag-print gmb-print booklet-print' });
  const print = async (which: 'page' | 'spread' | 'all') => {
    togglePrint(false);
    if (!issue) return;
    const shown = spreadAt(at, issue.pages.length, two());
    const list = which === 'all' ? issue.pages : which === 'page' ? [issue.pages[shown[0]]] : shown.map((i) => issue!.pages[i]);
    const made = list.map((pg) => renderPage(pg, env));
    // each sheet an anchor, so a saved PDF's page links (a jump's "Continued on page N", the
    // contents) still go to their page within the PDF
    const sheetId = (pg: PlacedPage) => `mag-sheet-${issue!.pages.indexOf(pg) + 1}`;
    printRoot.replaceChildren(...made.map((m, i) => h('div', { class: 'mag-print-sheet', id: sheetId(list[i]) }, m.el)));
    for (const a of printRoot.querySelectorAll<HTMLAnchorElement>('a[data-go^="go:mag/"]')) {
      const to = issue.pages[pageAt(a.dataset.go!.slice('go:mag/'.length))];
      if (to && list.includes(to)) a.href = `#${sheetId(to)}`;
    }
    document.body.append(printRoot);
    document.documentElement.classList.add('mag-printing');
    await Promise.all(made.map((m) => m.ready));
    await Promise.all([...printRoot.querySelectorAll('img')].filter((i) => i.src).map((i) => i.decode().catch(() => undefined)));
    titleForPrint(`${MAG.name}: ${issue.mag.issue}`);
    window.print();
  };
  const afterPrint = () => {
    titleAfterPrint();
    document.documentElement.classList.remove('mag-printing');
    printRoot.replaceChildren();
    printRoot.remove();
  };
  window.addEventListener('afterprint', afterPrint);
  const item = (label: string, which: 'page' | 'spread' | 'all') => h('button', { type: 'button', role: 'menuitem', onclick: () => void print(which) }, label);
  const choices = [item('This page', 'page'), item('The pages in view', 'spread'), item('The whole issue', 'all')];
  printMenu.append(...choices);
  const togglePrint = (open = printMenu.hidden) => {
    printMenu.hidden = !open;
    printBtn.setAttribute('aria-expanded', String(open));
    if (open) choices[0].focus();
    else printBtn.focus();
  };
  printMenu.addEventListener('keydown', (e) => {
    const index = choices.findIndex((choice) => choice === e.target);
    const last = choices.length - 1;
    if (e.key === 'Escape') togglePrint(false);
    else if (e.key === 'Home') choices[0].focus();
    else if (e.key === 'End') choices[last].focus();
    else if (e.key === 'ArrowDown') choices[(index + 1) % choices.length].focus();
    else if (e.key === 'ArrowUp') choices[(index + last) % choices.length].focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  // ---- links: the ones that open something on top run here; the rest are plain links
  root.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-go]');
    if (!a) return;
    if (a.classList.contains('mag-disc-link')) unlockAchievement('mag-disc');
    const handled = runGo(a.dataset.go!, {
      where: o.where,
      desk: o.desk,
      entry: (id) => entries.get(id),
      turnTo,
      issue: (n) => openIssue(n),
      close: () => o.onClose?.(),
    });
    if (handled) e.preventDefault();
    else if (o.onClose && a.target !== '_blank') o.onClose(); // leaving for another page: put the magazine down first
  });
  const onKey = (e: KeyboardEvent) => {
    // only while the magazine has the keys (not a box opened from it)
    if (!root.isConnected || !(root.contains(document.activeElement) || document.activeElement === document.body)) return;
    if (printMenu.contains(document.activeElement)) return;
    if (view === 'scroll' && zoomKey(e, sizes, 'width')) {
      if (o.onClose) e.stopImmediatePropagation();
      return;
    }
    if (e.key === 'Escape') {
      if (!printMenu.hidden) togglePrint(false);
      else if (toc.open) toc.open = false;
      else if (o.onClose) o.onClose();
      else return;
    } else if (e.key === 'ArrowRight' || (e.key === 'PageDown' && !zoom && !column)) go(1);
    else if (e.key === 'ArrowLeft' || (e.key === 'PageUp' && !zoom && !column)) go(-1);
    else if (e.key === 'Home' && !(e.target instanceof HTMLInputElement)) turnTo('1');
    else if (e.key === 'End') turnTo(String(issue?.pages.length ?? 1));
    else return;
    e.preventDefault();
    if (o.onClose) e.stopImmediatePropagation(); // not for the desk's PC underneath
  };
  window.addEventListener('keydown', onKey, true);
  const onResize = () => show();
  window.addEventListener('resize', onResize);

  /** Loads an issue into the viewer, at `start` (its cover by default). */
  const openIssue = (n: 1 | 2, start?: string) => {
    which = n;
    issue = undefined;
    tocList.replaceChildren();
    dropColumn();
    void loadIssue(n).then((l) => {
      if (!root.isConnected || which !== n) return;
      issue = l.issue;
      entries = l.entries;
      for (const e of [...l.issue.toc, ...l.issue.ads.map((a) => ({ ...a, title: `Ad: ${a.title}` }))])
        tocList.append(
          h(
            'li',
            { dataset: { section: e.section } },
            h('button', { type: 'button', onclick: () => ((toc.open = false), turnTo(e.page)) }, h('span', null, e.title), h('small', null, String(e.folio))),
          ),
        );
      at = Math.max(0, pageAt(start));
      o.onIssue?.(l.issue.mag);
      show();
    });
  };
  openIssue(which, o.start);

  const unpinch = pinchZoom(
    stage,
    sizes,
    () => percent,
    () => (view === 'scroll' ? column?.el : undefined),
  );

  return () => {
    unpinch();
    dropColumn();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('afterprint', afterPrint);
    afterPrint();
    root.remove();
  };
}

/** Opens the magazine over the page (the desk); resolves when it is put down. */
export function openMagazine(o: Omit<MagazineOptions, 'onClose'>): Promise<void> {
  return new Promise((resolve) => {
    const opener = document.activeElement as HTMLElement | null;
    const shut: HTMLElement[] = [];
    const overlay = h('div', { class: 'mag-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${MAG.name} magazine` });
    let dispose = () => {};
    let open = true;
    const close = () => {
      if (!open) return;
      open = false;
      dispose();
      overlay.remove();
      for (const el of shut) el.inert = false;
      opener?.focus({ preventScroll: true });
      resolve();
    };
    for (const el of document.body.children)
      if (el instanceof HTMLElement && !el.inert) {
        el.inert = true;
        shut.push(el);
      }
    document.body.append(overlay);
    dispose = mountMagazine(overlay, { ...o, onClose: close });
    overlay.querySelector<HTMLElement>('.mag-stage')?.focus({ preventScroll: true });
  });
}

/** The web's #/magazine page: the viewer filling the page, at ?page=<n>. Returns its dispose. */
export function renderMagazinePage(el: HTMLElement, start?: string, issue?: 1 | 2): () => void {
  el.replaceChildren();
  const main = h('main', { class: 'mag-main', 'aria-label': `${MAG.name} magazine` }, h('h1', { class: 'mag-sr' }, `${MAG.name}: ${MAG.tagline}`));
  el.append(main);
  return mountMagazine(main, { where: 'web', start, issue });
}
