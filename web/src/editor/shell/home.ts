// Home page: one game shown large (a featured one, or the one you chose; see
// homeShowcase.ts) and the library: tabs for the collections (your games, the Sandbox games,
// The Bard of Bizarre's once there are enough of them (bizarre.ts), the CD's gameware and the
// shareware; homeCategories.ts) with search and "New game" beside them, and the chosen
// collection's games as small picture tiles (homeCards.ts, laid out by homeLibraryCards.ts
// from homeLibrary.ts's lists). Choosing a collection features
// one of its games at random. On a wide window
// the game sits in a column beside the library and the page fits the window, the tiles
// scrolling by themselves when there are many; narrower, everything stacks. A chosen game is
// kept in the address (#/game/cd:<id> or #/game/my:<id>), with the collection and search
// (?tab=sandbox&q=snow), so a reload or a link shows the same.
import { isCeremony } from '../../project/ceremonies';
import { h, clear, keepEnterOnButton, toast } from '../core/ui';
import { loadLeanGameList } from '../../project/files';
import { hasBizarreTab } from '../../project/bizarre';
import { listDamagedCopies, listProjects, pruneDamagedCopies } from '../../project/storage';
import { onCatalogChanged } from '../../project/catalogWatch';
import './home.css';
import { PRODUCT } from '../../edition';
import type { HomeGame } from './homeGames';
// The showcase loads homeShowcase.css before the library cards load homeCopies.css.
import { categoryOf, homeLibrary, isByMaker, isOwn } from './homeLibrary';
import { showcase } from './homeShowcase';
import { icon } from './homeIcons';
import { homeFilters, hashKey, keep, showPath } from './homeFilters';
import { CATEGORIES, CATEGORY_KEY, FIRST_CATEGORY, oldCategory, pickFeatured, savedCategory, type Category } from './homeCategories';
import { shelfList } from './deletedShelf';
import { HISTORY_CHANGED, importHistory } from '../../imported/importHistory';
import { batchOf } from './importBatch';
import { lastUsed } from '../../project/projectUse';
import { NOTES_CHANGED } from '../../imported/gameNotes';
import { loadFinished } from './homeDone';
import { showQuestions } from './homeQuestions';
import { loadGrades } from '../../achievements/courseGrades';
import { currentRoute } from '../../urlState';
import { libraryCards } from './homeLibraryCards';
import { tilePacker } from './homeTilePack';
import { tileArrowKeys } from './homeTileKeys';
import { gettingStarted } from './homeGettingStarted';
import { homeImport, importTile, libraryDrops } from './homeDrop';

export interface HomeNav {
  openProject(id: string): void;
}

/** The last home page's watch on the catalog (one home page at a time). */
let unwatchHome: (() => void) | undefined;
/** Ends with the last home page: what it listens for on window goes with it. */
let homeLife = new AbortController();

export async function renderHome(root: HTMLElement, nav: HomeNav): Promise<void> {
  unwatchHome?.();
  unwatchHome = undefined;
  homeLife.abort(null);
  homeLife = new AbortController();
  const life = homeLife.signal;
  /** When this page is replaced (or at once, if another render already replaced it while this one was loading). */
  const atEnd = (f: () => void) => (life.aborted ? f() : life.addEventListener('abort', f, { once: true }));
  const catNav = h('div', { class: 'lib-cats', role: 'tablist', 'aria-label': 'Game collections' });
  // hidden until a category names it (an empty heading is a screen-reader and axe finding while the page draws)
  const libTitle = h('h2', { id: 'lib-title', hidden: true });
  const howDoI = h('div', { class: 'lib-hdi', hidden: true });
  // the collection in a line (cut short with … if it must be); More shows all of it
  const libLeadText = h('span', { class: 'lib-lead-text' });
  const leadMore = h(
    'button',
    {
      type: 'button',
      class: 'lib-lead-more',
      'aria-expanded': 'false',
      'aria-controls': 'lib-lead',
      // named from the start: showLead fills in the collection once the tabs are drawn
      'aria-label': 'More about this collection',
      onclick: () => showLead(leadMore.getAttribute('aria-expanded') !== 'true'),
    },
    'More',
  );
  const libLead = h('p', { class: 'lead', id: 'lib-lead' }, libLeadText, leadMore);
  const showLead = (all: boolean) => {
    const info = CATEGORIES.find((x) => x.id === filters.current)!;
    libLeadText.textContent = all ? info.lead : info.short;
    libLead.title = all ? '' : info.lead;
    libLead.classList.toggle('open', all);
    leadMore.setAttribute('aria-expanded', String(all));
    leadMore.textContent = all ? 'Less' : 'More';
    leadMore.setAttribute('aria-label', all ? `Less about ${info.name}` : `More about ${info.name}`);
  };
  const tiles = h('div', { id: 'lib-panel', class: 'cards lib-tiles', role: 'tabpanel' }, h('p', { class: 'meta' }, 'Loading…'));
  const search = h('input', {
    type: 'search',
    class: 'lib-search',
    placeholder: 'Find a game…',
    'aria-label': 'Find a game',
    // the deeper search (words inside games) starts reading when the box is first used, never at load
    onfocus: () => filters.deep.focus(),
    oninput: () => {
      filters.filterTiles();
      keep({ q: search.value.trim() });
    },
  });
  // where games come in, as one more tile: drop them on it (or anywhere in the library), or pick them
  const dropTile = importTile(nav, () => void refreshProjects());
  const lib = homeLibrary();
  const newGameBtn = h('button', { class: 'primary lib-new', type: 'button', onclick: () => void homeImport().then((m) => m.newGame(nav)) }, '+ New game');
  const communityBtn = h(
    'button',
    {
      class: 'primary',
      type: 'button',
      hidden: true,
      onclick: () => void import('../../community/submit').then((m) => m.submitCommunityGame()),
    },
    'Add your game',
  );
  // an import can bring in hundreds: all of them go at once (importRemove.ts, loaded when used)
  const removeAllBtn = h(
    'button',
    { type: 'button', class: 'lib-remove-all', hidden: true, onclick: () => void import('./importRemove').then((m) => m.removeImported(refreshProjects)) },
    'Remove all imported…',
  );
  const historyBtn = h(
    'button',
    {
      type: 'button',
      class: 'lib-remove-all',
      hidden: true,
      onkeydown: keepEnterOnButton,
      onclick: () => void import('./importHistoryDialog').then((m) => m.showImportHistory()),
    },
    'Import history…',
  );
  // the Starters' transcript (grades by course) and honors, one dialog with two tabs (transcriptDialog.ts)
  const transcriptBtn = h(
    'button',
    { type: 'button', class: 'lib-remove-all', hidden: true, onclick: () => void import('./transcriptDialog').then((m) => m.showTranscript()) },
    'Transcript',
  );
  let activeShelfDialog: AbortController | undefined;
  const recentBtn = h(
    'button',
    {
      type: 'button',
      class: 'lib-remove-all',
      hidden: true,
      onkeydown: keepEnterOnButton,
      onclick: async () => {
        if (activeShelfDialog) return;
        const watch = new AbortController();
        activeShelfDialog = watch;
        let destination: { element: Element; tileKey?: string; tileControl?: 'select' | 'more'; tabId?: string } | undefined;
        let restoredId: string | undefined;
        const refreshAfterShelfChange = async () => {
          await refreshProjects();
          // Focus recovery below needs the launcher's new visibility after the shelf changes.
          await recentButtonReady;
        };
        try {
          const { showRecentlyDeleted } = await import('./recentlyDeletedDialog');
          if (life.aborted) return;
          restoredId = await showRecentlyDeleted(refreshAfterShelfChange, () => {
            // The launcher can reopen the shelf while this dialog's restore finishes.
            activeShelfDialog = undefined;
            // A pending refresh replaces the library tiles and tabs. Remember the latest
            // choice and tile control while its button is still attached to the library.
            document.addEventListener(
              'focusin',
              (event) => {
                const element = event.target;
                if (!(element instanceof Element)) return;
                destination = {
                  element,
                  tileKey: tiles.contains(element) ? element.closest<HTMLElement>('.game-tile')?.dataset.key : undefined,
                  tileControl: element.closest('.tile-more') ? 'more' : 'select',
                  tabId: catNav.contains(element) ? element.id : undefined,
                };
              },
              { signal: watch.signal },
            );
          });
        } finally {
          if (activeShelfDialog === watch) activeShelfDialog = undefined;
          watch.abort();
        }
        if (life.aborted) return;
        if (destination && destination.element !== recentBtn) {
          if (document.activeElement !== document.body) return;
          // A reused tile's exact control can be connected again after losing focus.
          if (destination.element.isConnected) {
            if (tiles.contains(destination.element) && destination.element instanceof HTMLElement) destination.element.focus();
            return;
          }
          const { tileKey, tileControl, tabId } = destination;
          const tile = tileKey === undefined ? null : visibleTileButton(tileKey, tileControl);
          const tab = tabId ? catNav.querySelector<HTMLElement>(`#${CSS.escape(tabId)}`) : null;
          (tile ?? tab ?? search).focus();
        } else if (recentBtn.hidden) {
          const tile = restoredId === undefined ? null : visibleTileButton(`my:${restoredId}`);
          (tile ?? catNav.querySelector<HTMLElement>('[aria-selected="true"]'))?.focus();
        }
      },
    },
    'Recently deleted…',
  );
  // saves kept whole when the editor opened a damaged game: not games in the list (damagedCopiesDialog.ts)
  const damagedBtn = h(
    'button',
    {
      type: 'button',
      class: 'lib-remove-all',
      hidden: true,
      onkeydown: keepEnterOnButton,
      onclick: () => void import('./damagedCopiesDialog').then((m) => m.showDamagedCopies(refreshProjects)),
    },
    'Damaged copies…',
  );
  /** Focus follows the choice now; an older catalog read must never move it later. */
  const selectAndFocus = (c: Category) => {
    void select(c, true);
    catNav.querySelector<HTMLElement>(`#lib-tab-${c}`)?.focus();
  };
  const filters = homeFilters(lib, search, tiles, {
    select: (c, picked) => select(c, picked),
    selectAndFocus,
    atEnd,
    announce: (text) => announce(text),
    pack: () => pack(),
  });
  // a polite live region: choosing a game says so once, for screen readers
  const live = h('p', { class: 'vh', role: 'status', 'aria-live': 'polite' });
  const announce = (text: string) => {
    live.textContent = '';
    setTimeout(() => (live.textContent = text), 50);
  };
  const packer = tilePacker(tiles);
  const pack = () => packer.pack(isByMaker(filters.current), !!search.value.trim(), filters.current === 'imported' || filters.current === 'starter');
  const packWatch = new ResizeObserver(() => pack());
  packWatch.observe(tiles);
  atEnd(() => packWatch.disconnect()); // or it holds this page for good

  const visibleTileButton = (key: string, control: 'select' | 'more' = 'select') =>
    tiles.querySelector<HTMLElement>(`.game-tile:not([hidden])[data-key="${CSS.escape(key)}"] .tile-${control}`);

  const markSelected = () => {
    const key = top.game?.key;
    for (const t of tiles.querySelectorAll<HTMLElement>('.game-tile')) {
      const on = t.dataset.key === key;
      t.classList.toggle('selected', on);
      t.querySelector('.tile-select')?.setAttribute('aria-current', on ? 'true' : 'false');
    }
  };

  /** Shows a game at the top because the visitor chose it. */
  const choose = (game: HomeGame) => {
    top.show(game, {});
    showPath(['game', game.key]);
    markSelected();
    const r = top.el.getBoundingClientRect();
    if (r.top < 0 || r.top > innerHeight * 0.5)
      top.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    top.focusPlay();
    announce(`${game.title} featured`);
  };

  /** The games a collection can feature: its finished ones (all of yours). */
  const featurable = (c: Category) => lib.gamesOf(c).filter((g) => g.gam || g.community || isOwn(c));
  /**
   * Shows a game of collection `c` picked at random (homeCategories.ts pickFeatured), or of
   * Sandbox while `c` has none; its Another button picks again from the same collection.
   */
  const feature = (c: Category = filters.current) => {
    // this collection's, else Sandbox's, else any collection that has a game (a removed game must not stay on show)
    const from = [c, FIRST_CATEGORY, ...CATEGORIES.map((x) => x.id)].find((x) => featurable(x).length) ?? c;
    const pick = pickFeatured(
      featurable(from),
      top.game?.key,
      (g) => !!(g.entry?.rec ? g.entry.rec.length > 0 : g.entry?.files?.some((f) => f.endsWith('.rec'))),
    );
    if (!pick) return;
    top.show(pick, { featured: true, onAnother: () => feature(from) });
    showPath([]);
    markSelected();
  };

  /**
   * On My games or Imported, your game played or opened last (to carry on with); on another tab
   * (Sandbox after a reload, say), or with none of your own, a game featured from that tab.
   */
  const showStart = () => {
    // not the game an import of several saved last (projectUse.ts)
    const last = isOwn(filters.current) ? lastUsed(lib.projects, (id) => !!batchOf(id)) : undefined;
    if (!last) return feature();
    top.show(lib.mine(last), { resume: true });
    showPath([]);
    markSelected();
  };

  // The collections are tabs: arrow keys move between them, Tab goes on to the games.
  const renderCats = () => {
    const focusedId = catNav.contains(document.activeElement) ? document.activeElement?.id : undefined;
    // Graduations open from the Starters tab's own section, so they don't count as Starters.
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, lib.gamesOf(c.id).filter((g) => !isCeremony(g.entry?.id ?? '')).length]));
    const children = [
      ...lib.shownCats().map((c) => {
        const button =
          catNav.querySelector<HTMLButtonElement>(`#lib-tab-${c.id}`) ??
          h(
            'button',
            {
              id: `lib-tab-${c.id}`,
              class: 'lib-cat',
              type: 'button',
              role: 'tab',
              'aria-controls': 'lib-panel',
              title: c.lead,
              onclick: () => void select(c.id, true),
            },
            icon(c.icon),
            h('span', { class: 'lib-cat-name' }, c.name),
            h('span', { class: 'lib-cat-count' }),
          );
        const selected = c.id === filters.current;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
        clear(button.querySelector('.lib-cat-count')!, String(counts[c.id]), h('span', { class: 'vh' }, ` game${counts[c.id] === 1 ? '' : 's'}`));
        return button;
      }),
      // until the catalog is in, Bizarre's tab may be coming: its place is kept so the rows below don't drop
      ...(lib.catalog.length || lib.catalogError
        ? []
        : [
            h(
              'span',
              { class: 'lib-cat', 'aria-hidden': 'true', style: 'visibility:hidden' },
              icon('help'),
              h('span', { class: 'lib-cat-name' }, 'Bizarre'),
              h('span', { class: 'lib-cat-count' }, '00'),
            ),
          ]),
    ];
    // Keep surviving buttons attached, including during a keyboard press while loading.
    for (const child of [...catNav.children]) if (!children.includes(child as HTMLElement)) child.remove();
    children.forEach((child, index) => {
      const current = catNav.children.item(index);
      if (current !== child) catNav.insertBefore(child, current);
    });
    if (focusedId) (catNav.querySelector<HTMLElement>(`#${CSS.escape(focusedId)}`) ?? catNav.querySelector<HTMLElement>('[aria-selected="true"]'))?.focus();
  };
  // Arrow keys move between the tiles (Tab stops once per tile); Home and End go to the ends.
  tileArrowKeys(tiles, () => CATEGORIES.find((c) => c.id === filters.current)?.name ?? '');

  catNav.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -99, End: 99 }[e.key];
    if (!step) return;
    e.preventDefault();
    const cats = lib.shownCats();
    const i = cats.findIndex((c) => c.id === filters.current);
    const next = cats[Math.max(0, Math.min(cats.length - 1, Math.abs(step) > 1 ? (step < 0 ? 0 : 99) : (i + step + cats.length) % cats.length))];
    selectAndFocus(next.id);
  });

  let selectionGeneration = 0;
  let recentButtonReady: Promise<void> | undefined;
  /** Shows a collection; remembered when the visitor picked it. */
  const select = async (c: Category, picked = false) => {
    const generation = ++selectionGeneration;
    // a Bizarre tab remembered from a catalog that had one: its games are with the shareware now
    if (c === 'bizarre' && !hasBizarreTab(lib.catalog)) c = 'cd';
    // a Special tab remembered from a day one was out: none is listed now
    if (c === 'special' && !lib.shownCats().some((x) => x.id === 'special')) c = FIRST_CATEGORY;
    const changed = c !== filters.current;
    filters.current = c;
    // another collection chosen: one of its games is featured at the top (an empty one keeps the game shown)
    if (picked && changed && featurable(c).length) feature(c);
    if (picked) {
      keep({ tab: c });
      try {
        localStorage.setItem(CATEGORY_KEY, c);
      } catch {
        /* not remembered */
      }
    }
    renderCats();
    tiles.setAttribute('aria-labelledby', `lib-tab-${c}`);
    const info = CATEGORIES.find((x) => x.id === c)!;
    libTitle.textContent = info.name;
    libTitle.hidden = false;
    showLead(false);
    filters.sortBox.hidden = !isOwn(c) || lib.own(c).length < 2;
    removeAllBtn.hidden = c !== 'imported' || !lib.own(c).length;
    historyBtn.hidden = c !== 'imported' || !importHistory().length;
    // games deleted in the last 7 days (deletedShelf.ts) can come back from My games and Imported
    // Keep the current button available until its new count is ready.
    if (!isOwn(c)) {
      recentBtn.hidden = true;
      recentButtonReady = undefined;
    } else {
      recentButtonReady = shelfList()
        .then((recent) => {
          if (generation === selectionGeneration && !life.aborted) recentBtn.hidden = !recent.length;
        })
        .catch(() => undefined);
    }
    if (c !== 'mine') damagedBtn.hidden = true;
    else
      void listDamagedCopies()
        .then((l) => {
          if (generation === selectionGeneration) damagedBtn.hidden = !l.length;
        })
        .catch(() => undefined);
    // the Starters' "How do I…?" questions, loaded when that tab is first shown
    howDoI.hidden = c !== 'starter';
    if (c === 'starter') void showQuestions(howDoI, async () => (await import('./howDoIIndex')).howDoIIndex({ compact: true }));
    filters.ratingBox.hidden = c !== 'imported' || !lib.own(c).length;
    filters.tagBox.hidden = filters.ratingBox.hidden;
    filters.doneBox.hidden = c !== 'starter';
    filters.levelBox.hidden = c !== 'starter';
    transcriptBtn.hidden = c !== 'starter';
    const finished = c === 'starter' ? await loadFinished() : new Set<string>();
    if (generation !== selectionGeneration) return;
    newGameBtn.hidden = c === 'community';
    communityBtn.hidden = c !== 'community';
    const cards = libraryCards(
      lib,
      c,
      filters.ratingFilter,
      {
        choose,
        more: (game, anchor) => void import('./homeTileMenu').then((m) => m.homeTileMenu(anchor, game, refreshProjects)),
        browse: selectAndFocus,
        newGame: () => void homeImport().then((m) => m.newGame(nav)),
      },
      { finished, filter: filters.doneFilter, grades: c === 'starter' ? loadGrades() : {}, level: filters.level },
    );
    // The import target stays first, including after sorting or filtering the games.
    if (isOwn(c)) {
      dropTile.classList.remove('over');
      cards.unshift(dropTile);
    }
    // Keep the page from jumping while the tiles are swapped.
    tiles.style.minHeight = `${tiles.offsetHeight}px`;
    packer.reset();
    clear(tiles, ...cards);
    filters.filterTiles();
    markSelected();
    requestAnimationFrame(() => (tiles.style.minHeight = ''));
  };

  const refreshProjects = async () => {
    lib.projects = await listProjects().catch(() => []);
    await lib.loadWalkBadges();
    filters.readTags();
    // renamed or saved since: made afresh
    lib.forgetOwn();
    const key = top.game?.key;
    const now = key && lib.findGame(key);
    if (!now) showStart();
    else if (now.kind === 'mine') top.show(now, {});
    await select(filters.current);
  };

  const top = showcase(nav, refreshProjects, life);
  const start = gettingStarted();

  clear(
    root,
    h(
      'main',
      { class: 'home' },
      h('h1', { class: 'sr-only' }, PRODUCT),
      top.el,
      h(
        'section',
        { id: 'library', class: 'library', 'aria-labelledby': 'lib-title' },
        h('div', { class: 'lib-bar' }, catNav, h('div', { class: 'lib-find' }, search, newGameBtn, communityBtn)),
        h(
          'div',
          { class: 'lib-about' },
          libTitle,
          libLead,
          filters.sortBox,
          filters.ratingBox,
          filters.tagBox,
          filters.doneBox,
          filters.levelBox,
          transcriptBtn,
          historyBtn,
          recentBtn,
          damagedBtn,
          removeAllBtn,
          start.howBtn,
        ),
        howDoI,
        tiles,
        live,
      ),
      start.section(),
    ),
  );

  // On a wide window Getting started fills the space under the game only when it fits there.
  start.fit(root.querySelector<HTMLElement>('.home-start')!, top.el, life);

  // on My games and Imported, files dropped anywhere in the library come in (the tile lights up)
  libraryDrops(
    root.querySelector<HTMLElement>('#library')!,
    dropTile,
    () => isOwn(filters.current),
    nav,
    () => void refreshProjects(),
  );

  // the tabs stand in their place before the lists load, so the page below them doesn't jump
  renderCats();
  // copies kept by mistake (the same bytes as a sound original) go before the lists are read
  await pruneDamagedCopies();
  lib.projects = await listProjects().catch(() => []);
  await lib.loadWalkBadges();
  filters.readTags();
  if (!savedCategory() && lib.projects.length) filters.current = lib.own('mine').length ? 'mine' : 'imported';
  renderCats();
  try {
    lib.catalog = await loadLeanGameList();
    // My games drawn before the catalog came had no original to name ("copy of …"): made afresh
    lib.forgetOwn();
  } catch {
    lib.catalogError = 'These games are unavailable offline until they have been opened once.';
  }
  // the collection in the address (#/?tab=sandbox) comes back, before a game is featured from it
  const { tab, q } = currentRoute().params;
  const tabbed = CATEGORIES.find((c) => c.id === oldCategory(tab))?.id;
  if (tabbed) filters.current = tabbed;
  // a link to a game shows it, in its own collection
  const chosen = lib.findGame(hashKey());
  if (chosen) {
    top.show(chosen, {});
    filters.current = categoryOf(chosen);
    // …and its Saves & scores, when the address had it open (#/game/<key>?saves=3)
    const saves = currentRoute().params.saves;
    if (saves) top.openSaves(saves);
  } else {
    // your own games live in the browser that made them: a link to one opens only there
    if (hashKey().startsWith('my:'))
      toast('That game was made in another browser (or deleted), so it isn’t here. Ask for the game itself: its Download button saves it.');
    // …and a link to a game the catalog doesn't list says so, rather than quietly showing another
    else if (hashKey() && !lib.catalogError) toast('That game isn’t in the catalog (the link may be old). Here are all the games.');
    showStart();
  }
  // …and the collection and search in the address (#/?tab=sandbox&q=snow) come back too
  if (tabbed) filters.current = tabbed;
  if (q) search.value = q;
  await select(filters.current);
  // Getting started shows once the game above it and the tabs are in place (it may turn out clipped)
  root.querySelector('.home-start')?.classList.add('ready');

  // a secret game revealed or hidden again (the felt eggs, EGG.EXE): the collections, their
  // counts and the game at the top follow without a reload
  const page = root.querySelector<HTMLElement>('main.home')!;
  const unwatch = (unwatchHome = onCatalogChanged(async () => {
    if (!page.isConnected) return unwatch();
    try {
      lib.catalog = await loadLeanGameList();
    } catch {
      return;
    }
    if (!page.isConnected) return;
    lib.forgetUnlisted();
    const key = top.game?.key;
    if (key && !lib.findGame(key)) showStart();
    await select(filters.current);
  }));
  atEnd(unwatch); // not only at the next page: two renders can overlap, and the first one's watch would be lost
  // a rating or note changed (the panel's stars, the note dialog): Imported's tiles redraw, once a frame at most
  let redraw = 0;
  const onNotes = () => {
    if (!page.isConnected) return removeEventListener(NOTES_CHANGED, onNotes);
    if (filters.current !== 'imported' || redraw) return;
    redraw = requestAnimationFrame(() => {
      redraw = 0;
      // the tile with the keyboard on it keeps it
      const key = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.game-tile')?.dataset.key;
      void select(filters.current).then(() => key && visibleTileButton(key)?.focus());
    });
  };
  addEventListener(NOTES_CHANGED, onNotes, { signal: life });
  // an import that failed (and redrew nothing) still shows the way to read it again
  addEventListener(HISTORY_CHANGED, () => (historyBtn.hidden = filters.current !== 'imported' || !importHistory().length), { signal: life });
}
