// "What you've done" (#/achievements): every achievement by part of the site, with how far
// along the counted ones are and when each was unlocked, as badges of one size. Hidden ones show
// "???" and a vague hint until they are. A badge opens its details (details.ts). The same record the desk's ACHIEVE.EXE shows (store.ts). A Reset at the
// bottom (behind a closed "Start over…") forgets them all, after asking for the word RESET.
import './page.css';
import { badgeIcon } from './badgeArt';
import { h, clear, modal, toast } from '../editor/core/ui';
import { ACHIEVEMENTS, CATEGORIES, achievementById, barPercent, progressOf, shownText, type Achievement } from './catalog';
import { openDetails } from './details';
import { refreshGoals } from './goals';
import { ACHIEVEMENTS_CHANGED, loadAchievements, resetAchievements, type AchievementRecord } from './store';

const TAB_KEY = 'gm-ach-tab';
/** The category last shown, kept for this tab so a redraw or a return to the page finds it again. */
function savedTab(): string {
  let id: string | null = null;
  try {
    id = sessionStorage.getItem(TAB_KEY);
  } catch {
    /* no storage */
  }
  return CATEGORIES.some((c) => c.id === id) ? id! : CATEGORIES[0].id;
}
function saveTab(id: string): void {
  try {
    sessionStorage.setItem(TAB_KEY, id);
  } catch {
    /* no storage */
  }
}

/** The three view switches, kept in localStorage (a browser without it keeps them until the page closes). */
const PREFS = { dates: 'gm-ach-dates', progress: 'gm-ach-progress', hideEarned: 'gm-ach-hide-unearned' } as const;
type Pref = keyof typeof PREFS;
const loadPref = (k: Pref): boolean => {
  try {
    return localStorage.getItem(PREFS[k]) === '1';
  } catch {
    return false;
  }
};
const savePref = (k: Pref, on: boolean): void => {
  try {
    localStorage.setItem(PREFS[k], on ? '1' : '0');
  } catch {
    /* no storage */
  }
};

const LEAD =
  'Making games, playing them, watching walkthroughs and poking around the 1994 desk all count. They are kept in this browser, for the web pages and the desk alike. A few are hidden until you find them.';

const dateOf = (t: number) => new Date(t);
const longDate = (t: number) => dateOf(t).toLocaleDateString('en-US', { dateStyle: 'medium' } as Intl.DateTimeFormatOptions);
// "Nov 1" and "2026" as two short lines, so the turned date fits a card no taller than one without it
const shortDate = (t: number) => [dateOf(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), String(dateOf(t).getFullYear())];

function bar(n: number, of: number, label: string): HTMLElement {
  const pct = barPercent(n, of);
  return h(
    'div',
    {
      class: 'ach-bar',
      role: 'progressbar',
      'aria-label': label,
      'aria-valuemin': '0',
      'aria-valuemax': String(of),
      'aria-valuenow': String(n),
      'aria-valuetext': `${n} of ${of}`,
    },
    h('span', { style: `width:${pct}%` }),
  );
}

function card(a: Achievement, r: AchievementRecord, open: () => void, dates: boolean, progress: boolean): HTMLElement {
  const when = r.unlocked[a.id];
  const shown = shownText(a, !!when);
  const p = progressOf(a, r);
  const secret = a.hidden && !when;
  const count = p ? `${p.n} of ${p.of}${a.unit ? ` ${a.unit}` : ''}` : '';
  return h(
    'li',
    null,
    h(
      'button',
      {
        type: 'button',
        class: `ach-card${when ? ' is-done' : ''}${dates && when ? ' has-when' : ''}${secret ? ' is-hidden' : ''}${when && a.hard ? ' is-gold' : ''}`,
        'data-id': a.id,
        'aria-haspopup': 'dialog',
        title: secret ? 'Hidden achievement: show its hint' : `${shown.title}: show the details`,
        onclick: open,
      },
      h('span', { class: 'ach-icon', 'aria-hidden': 'true' }, badgeIcon(a, !!when)),
      // the state in words too, for a screen reader (the frame and the lock or check are for the eye)
      h('span', { class: 'sr-only' }, when ? 'Unlocked. ' : 'Locked. '),
      h(
        'span',
        { class: 'ach-body' },
        h(
          'span',
          { class: 'ach-title' },
          secret
            ? [h('span', { 'aria-hidden': 'true' }, shown.title), h('span', { class: 'sr-only' }, 'Hidden achievement')]
            : [
                shown.title,
                a.level
                  ? [
                      ' ',
                      h('span', { class: 'ach-level', 'aria-hidden': 'true' }, `Lv ${a.level.n}/${a.level.of}`),
                      h('span', { class: 'sr-only' }, `, level ${a.level.n} of ${a.level.of}`),
                    ]
                  : null,
              ],
        ),
        progress
          ? h(
              'span',
              { class: 'ach-progress' },
              p
                ? [
                    h('span', { class: 'ach-bar', 'aria-hidden': 'true' }, h('span', { style: `width:${barPercent(p.n, p.of)}%` })),
                    // the unit ("kinds of file") is in the description; beside a bar of a useful width it is said, not shown
                    h('span', { title: count }, `${p.n} of ${p.of}`, a.unit ? h('span', { class: 'sr-only' }, ` ${a.unit}`) : null),
                  ]
                : null,
            )
          : null,
      ),
      // earned only, and only the date, along the card's right edge; a screen reader still hears "Unlocked <date>"
      dates && when
        ? h(
            'span',
            { class: 'ach-when' },
            h(
              'time',
              { datetime: dateOf(when).toISOString(), title: longDate(when) },
              h('span', { class: 'sr-only' }, 'Unlocked '),
              ...shortDate(when).map((line, i) => h('span', {}, i ? h('span', { class: 'sr-only' }, ', ') : null, line)),
            ),
          )
        : null,
    ),
  );
}

/** Start over: closed by default and last on the page, so it takes two deliberate steps and a typed word. */
function startOver(r: AchievementRecord, isOpen: () => boolean, setOpen: (v: boolean) => void): HTMLElement {
  const trigger = h(
    'button',
    {
      type: 'button',
      class: 'danger',
      onclick: async () => {
        if (!(await confirmReset())) return trigger.focus();
        try {
          await resetAchievements();
        } catch {
          toast('Could not reset achievements. Please try again.', 'error');
          trigger.focus();
          return;
        }
        void refreshGoals();
      },
    },
    'Reset achievements…',
  );
  const det = h(
    'details',
    { class: 'ach-start-over', open: isOpen() || undefined, ontoggle: () => setOpen(det.open) },
    h('summary', null, 'Start over…'),
    h(
      'p',
      null,
      `Forget every achievement in this browser (${Object.keys(r.unlocked).length} earned so far). Your games, saves, tin hearts and felt eggs stay as they are.`,
    ),
    trigger,
  );
  return det;
}

/** Asks for the word RESET; the Reset button stays off until it is typed. */
function confirmReset(): Promise<boolean> {
  return modal<boolean>('Reset achievements?', (close) => {
    const input = h('input', { type: 'text', id: 'ach-reset-word', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', autofocus: true });
    const go = h('button', { type: 'button', class: 'danger-solid', disabled: true, onclick: () => close(true) }, 'Reset');
    const ok = () => input.value.trim().toUpperCase() === 'RESET';
    input.addEventListener('input', () => (go.disabled = !ok()));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (ok()) close(true);
      }
    });
    return [
      h('p', null, 'Every achievement and its date will be forgotten in this browser, and the Starters’ Done marks, Transcript and certificates start over.'),
      h('p', { class: 'ach-reset-warn' }, 'This cannot be undone.'),
      h(
        'p',
        null,
        'Your games, saves, tin hearts and felt eggs stay as they are. Hearts, eggs and scores already in your saves won’t count toward badges again.',
      ),
      h('p', null, h('label', { for: 'ach-reset-word' }, 'Type RESET to go ahead: '), input),
      h('div', { class: 'buttons' }, h('button', { type: 'button', onclick: () => close(false) }, 'Cancel'), go),
    ];
  }).then((v) => !!v);
}

export function renderAchievements(el: HTMLElement): void {
  const main = h('main', { class: 'ach-page' });
  clear(el, main);
  // every badge in page order, for the details' Previous and Next
  const ordered = CATEGORIES.flatMap((c) => ACHIEVEMENTS.filter((a) => a.category === c.id));
  let record: AchievementRecord | undefined;
  let tab = savedTab();
  let startOpen = false;
  const prefs: Record<Pref, boolean> = { dates: loadPref('dates'), progress: loadPref('progress'), hideEarned: loadPref('hideEarned') };
  // a badge may be in a tab that isn't shown (Previous and Next walk them all): show that tab first
  const badge = (id: string) => {
    const cat = achievementById(id)?.category;
    if (cat && cat !== tab && record) {
      tab = cat;
      saveTab(cat);
      draw(record);
    }
    return main.querySelector<HTMLElement>(`.ach-card[data-id="${id}"]`);
  };
  const open = (a: Achievement) => {
    const first = record;
    // with unearned badges hidden, Previous and Next walk only the badges on screen
    const walk = prefs.hideEarned && first ? ordered.filter((b) => first.unlocked[b.id]) : ordered;
    if (first) openDetails(walk, walk.indexOf(a), () => record ?? first, badge);
  };
  function draw(r: AchievementRecord, focusTab = false): void {
    record = r;
    const total = ACHIEVEMENTS.length;
    const done = ACHIEVEMENTS.filter((a) => r.unlocked[a.id]).length;
    const cat = CATEGORIES.find((c) => c.id === tab) ?? CATEGORIES[0];
    const all = ACHIEVEMENTS.filter((a) => a.category === cat.id);
    const got = all.filter((a) => r.unlocked[a.id]).length;
    const list = prefs.hideEarned ? all.filter((a) => r.unlocked[a.id]) : all;
    const unearned = all.length - got;
    const tabId = (id: string) => `ach-tab-${id}`;
    const focused = main.querySelector('[role="tablist"]')?.contains(document.activeElement);
    const choose = (id: string, focus: boolean) => {
      tab = id;
      saveTab(id);
      draw(r, focus);
    };
    const tabs = h(
      'div',
      { class: 'ach-tabs', role: 'tablist', 'aria-label': 'Parts of the site' },
      ...CATEGORIES.map((c, i) => {
        const n = ACHIEVEMENTS.filter((a) => a.category === c.id);
        const selected = c.id === cat.id;
        return h(
          'button',
          {
            type: 'button',
            role: 'tab',
            id: tabId(c.id),
            class: 'ach-tab',
            'aria-selected': String(selected),
            'aria-controls': 'ach-panel',
            tabindex: selected ? '0' : '-1',
            onclick: () => choose(c.id, false),
            onkeydown: (e: KeyboardEvent) => {
              const last = CATEGORIES.length - 1;
              const to =
                e.key === 'ArrowRight' || e.key === 'ArrowDown'
                  ? (i + 1) % CATEGORIES.length
                  : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                    ? (i + last) % CATEGORIES.length
                    : e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? last
                        : -1;
              if (to < 0) return;
              e.preventDefault();
              choose(CATEGORIES[to].id, true);
            },
          },
          h('span', { class: 'ach-tab-title' }, c.title),
          h('span', { class: 'ach-tab-count' }, `${n.filter((a) => r.unlocked[a.id]).length} of ${n.length}`),
        );
      }),
    );
    const toggle = (k: Pref, icon: string, label: string) =>
      h(
        'button',
        {
          type: 'button',
          class: 'ach-tool',
          'aria-pressed': String(prefs[k]),
          title: label,
          'aria-label': label,
          onclick: () => {
            prefs[k] = !prefs[k];
            savePref(k, prefs[k]);
            draw(r);
            main.querySelector<HTMLElement>(`.ach-tool[data-k="${k}"]`)?.focus({ preventScroll: true });
          },
          'data-k': k,
        },
        icon,
      );
    const toggles = [toggle('dates', '📅', 'Show dates'), toggle('progress', '📊', 'Show progress'), toggle('hideEarned', '🙈', 'Hide unearned')];
    const panel = h(
      'section',
      { id: 'ach-panel', role: 'tabpanel', 'aria-labelledby': tabId(cat.id), class: 'ach-section' },
      h('div', { class: 'ach-section-head' }, h('h2', null, cat.title), h('span', { class: 'ach-count' }, `${got} of ${all.length}`)),
      h('p', { class: 'ach-blurb' }, cat.blurb),
      bar(got, all.length, `${cat.title}: unlocked`),
      prefs.hideEarned ? h('p', { class: 'ach-hidden-note', role: 'status' }, `${unearned} not yet earned ${unearned === 1 ? 'is' : 'are'} hidden.`) : null,
      h(
        'ul',
        { class: `ach-grid${prefs.dates ? ' with-dates' : ''}${prefs.progress ? ' with-progress' : ''}` },
        ...list.map((a) => card(a, r, () => open(a), prefs.dates, prefs.progress)),
      ),
    );
    clear(
      main,
      h(
        'header',
        { class: 'ach-head' },
        h(
          'div',
          { class: 'ach-head-row' },
          h('h1', null, 'What you’ve done'),
          h(
            'button',
            {
              type: 'button',
              class: 'ach-tool ach-info',
              'aria-haspopup': 'dialog',
              'aria-label': 'About this page',
              title: 'About this page',
              onclick: () =>
                void modal<void>('What you’ve done', (close) =>
                  h(
                    'div',
                    null,
                    h('p', null, LEAD),
                    h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'primary', onclick: () => close(undefined) }, 'Close')),
                  ),
                ),
            },
            'ℹ️',
          ),
          h(
            'div',
            { class: 'ach-summary' },
            h('strong', null, `${done} of ${total}`),
            h('span', null, ' unlocked'),
            bar(done, total, 'All achievements: unlocked'),
          ),
          h('div', { class: 'ach-tools', role: 'group', 'aria-label': 'What each badge shows' }, ...toggles),
        ),
        tabs,
      ),
      panel,
      startOver(
        r,
        () => startOpen,
        (v) => (startOpen = v),
      ),
    );
    if (focusTab || focused) {
      const selected = tabs.querySelector<HTMLElement>(`#${tabId(cat.id)}`);
      selected?.focus({ preventScroll: true });
      selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  const update = () => {
    if (!main.isConnected) return window.removeEventListener(ACHIEVEMENTS_CHANGED, update);
    const y = scrollY;
    void loadAchievements().then((r) => {
      draw(r);
      scrollTo(0, y);
    });
  };
  window.addEventListener(ACHIEVEMENTS_CHANGED, update);
  void loadAchievements().then(draw);
  // the catalog's totals may have changed since they were last counted
  void refreshGoals();
}
