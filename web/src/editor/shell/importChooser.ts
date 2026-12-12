// The dialogs of an import that holds more than one game (homeImport.ts): looking through
// the zips, with a progress bar and Cancel; the games found, each with its title screen
// (importThumbs.ts), to tick the ones to import; importing them one at a time, again with
// Cancel; and what was found when no game was.
import { progressAnnouncements } from '../core/progressAnnouncements';
import { h, modal } from '../core/ui';
import { sizeText, totalsOf, totalsText } from '../../imported/collectionPreview';
import { scanImport, scanSummary, type FoundGame, type GameReader, type ScanFile, type ScanReport } from '@lewismoten/gamemaker-sandbox-archives/scan';
import { importThumbs } from './importThumbs';
import './importChooser.css';

/** A dialog that runs `work` (told how far it got) and closes when it ends; Cancel or Esc stops it. */
export function working<T>(
  title: string,
  start: string,
  work: (signal: AbortSignal, tell: (done: number, total: number, what: string) => void) => Promise<T>,
): Promise<T | undefined> {
  const ctl = new AbortController();
  let ended = false;
  return modal<T>(title, (close) => {
    // no value until the first count: an indeterminate bar (activity), not a real-looking 0%
    const bar = h('progress', { max: '1', 'aria-label': title });
    const line = h('p', { class: 'ic-line' }, start);
    const spoken = h('p', { class: 'sr-only', role: 'status' });
    const speech = progressAnnouncements((text) => (spoken.textContent = text));
    queueMicrotask(() => {
      if (!ended) speech.progress(start);
    });
    const end = (v: T | undefined) => {
      if (ended) return;
      ended = true;
      ctl.abort();
      close(v);
    };
    void work(ctl.signal, (done, total, what) => {
      bar.max = Math.max(1, total);
      bar.value = done;
      line.textContent = what;
      if (spoken.isConnected && !ended) speech.progress(what);
    }).then(end, () => end(undefined));
    return h(
      'div',
      { class: 'ic-work' },
      line,
      spoken,
      bar,
      h('div', { class: 'buttons' }, h('button', { type: 'button', onclick: () => end(undefined) }, 'Cancel')),
    );
  }).finally(() => ((ended = true), ctl.abort()));
}

/** Looks through what was given for its games; undefined when canceled. */
export function scanWithProgress(given: ScanFile[]): Promise<ScanReport | undefined> {
  const zips = given.filter((f) => /\.zip$/i.test(f.path)).length;
  // a few files are looked through at once; only zips take long enough to show
  if (zips < 2) return scanImport(given);
  return working('Looking for games', `Opening ${zips} zips…`, (signal, tell) =>
    scanImport(given, {
      signal,
      onProgress: (done, total, path) => tell(done, total, path ? `Zip ${done + 1} of ${total}: ${path}` : 'Done.'),
    }),
  );
}

/** Zips with no game, and those that could not be read, folded away under the summary. */
function zipNotes(r: ScanReport): HTMLElement | undefined {
  const rows = [
    ...r.emptyZips.map((z) => h('li', null, z.path, h('small', null, ` · no .GAM file: ${z.held}`))),
    ...r.badZips.map((z) => h('li', null, z.path, h('small', null, ` · ${z.error}`))),
  ];
  if (!rows.length) return undefined;
  if (!r.games.length && rows.length === 1 && r.badZips.length) return h('ul', null, ...rows);
  return h('details', { class: 'ic-notes' }, h('summary', null, `Zips with no game (${rows.length})`), h('ul', null, ...rows));
}

/** Files whose contents aren't what their extension says, folded away under the summary. */
function misnamedNotes(r: ScanReport): HTMLElement | undefined {
  const rows = (r.misnamed ?? []).map((m) => h('li', null, m.path, h('small', null, ` · doesn’t look like ${m.says}; it may be another kind of file renamed`)));
  if (!rows.length) return undefined;
  return h('details', { class: 'ic-notes' }, h('summary', null, `Files not what their extension says (${rows.length})`), h('ul', null, ...rows));
}

/** Loose files that were left out because they don't look like a game's, folded away under the summary. */
function looseNotes(r: ScanReport): HTMLElement | undefined {
  if (!r.loose.length || r.zips) return undefined;
  const rows = r.loose.map((f) => h('li', null, f.path));
  return h('details', { class: 'ic-notes' }, h('summary', null, `Files left out (${rows.length})`), h('ul', null, ...rows));
}

/** Says what was found when no game was; nothing is imported. */
export function showNothingFound(r: ScanReport): Promise<void> {
  const empty = r.zips === 1 && !r.looseErrors?.length && !r.loose.length && r.emptyZips[0]?.empty;
  const what = r.looseErrors?.length
    ? 'Rename or deselect one of the colliding files and try again.'
    : 'A game is a folder or zip with a .GAM file in it, so nothing was imported.';
  return modal<void>(empty ? 'This archive is empty' : 'No game found', (close) => [
    h('p', null, empty ? `${r.emptyZips[0].path} contains no files to import.` : `${scanSummary(r)}. ${what}`),
    empty ? null : zipNotes(r),
    looseNotes(r),
    ...(r.looseErrors ?? []).map((error) => h('p', null, error)),
    misnamedNotes(r),
    h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'primary', onclick: () => close(undefined) }, 'OK')),
  ]).then(() => undefined);
}

/**
 * Lists the games found to tick the ones to import. `noImport` says why a game can't be (a
 * shareware game); `unticked` why one is left unticked, though it can be ticked (one removed
 * before: imported/removedGames.ts), as a leftover .gam is.
 */
export async function chooseGames(
  r: ScanReport,
  noImport: (g: FoundGame) => string | undefined,
  reader: GameReader,
  unticked: (g: FoundGame) => string | undefined = () => undefined,
): Promise<FoundGame[] | undefined> {
  const list = h('ul', { class: 'ic-list', 'aria-label': 'Games found', tabindex: '-1' });
  const thumbs = importThumbs(reader, list);
  const chosen = await modal<FoundGame[]>('Import games', (close) => {
    const boxes: [HTMLInputElement, FoundGame, boolean][] = [];
    const go = h('button', { type: 'submit', class: 'primary' });
    const totals = h('p', { class: 'ic-totals', 'aria-live': 'polite' });
    const count = () => {
      const n = boxes.filter(([b]) => b.checked).length;
      const ticked = totalsOf(boxes.filter(([b]) => b.checked).map(([, g]) => g));
      totals.textContent = `Everything found: ${totalsText(totalsOf(r.games))}. Ticked: ${n ? totalsText(ticked) : 'none'}.`;
      go.textContent = n === 1 ? 'Import 1 game' : `Import ${n} games`;
      go.disabled = !n;
    };
    const rows = r.games.map((g, i) => {
      const why = noImport(g);
      const before = unticked(g);
      // a leftover, or a game removed before: listed, but only imported when ticked by hand
      const aside = !!(g.leftover || before);
      const box = h('input', { type: 'checkbox', checked: !why && !aside, disabled: !!why, onchange: count, 'aria-describedby': `ic-from-${i}` });
      if (!why) boxes.push([box, g, aside]);
      const thumb = thumbs.thumb(g);
      // the picture ticks its game too, as its words do
      thumb.addEventListener('click', () => box.disabled || box.click());
      return h(
        'li',
        null,
        thumb,
        h(
          'label',
          { class: 'ic-game' },
          box,
          h('span', { class: 'ic-name' }, g.name),
          h(
            'small',
            { class: 'ic-from', id: `ic-from-${i}` },
            [
              g.from || 'the files picked',
              `${g.fileCount} ${g.fileCount === 1 ? 'file' : 'files'}${g.bytes ? `, ${sizeText(g.bytes)}` : ''}`,
              g.missing && !g.leftover && `${g.missing} ${g.missing === 1 ? 'file' : 'files'} missing`,
              g.leftover,
              g.alsoIn && `also in ${g.alsoIn.join(', ')}`,
              before,
              why,
            ]
              .filter(Boolean)
              .join(' · '),
          ),
        ),
      );
    });
    // Select all leaves the leftovers (a test .gam missing files) and games removed before unticked: tick one to take it too
    const all = (on: boolean) => () => {
      for (const [b, , aside] of boxes) b.checked = on && !aside;
      count();
    };
    const asides = boxes.filter(([, , aside]) => aside).length;
    count();
    const left = r.loose.length
      ? ` ${r.loose.length} other ${r.loose.length === 1 ? 'file is' : 'files are'} in no game and ${r.loose.length === 1 ? 'is' : 'are'} left out.`
      : '';
    return h(
      'form',
      {
        class: 'ic-choose',
        onsubmit: (e: Event) => {
          e.preventDefault();
          close(boxes.filter(([b]) => b.checked).map(([, g]) => g));
        },
      },
      h(
        'p',
        { class: 'ic-summary' },
        `${scanSummary(r)}.${left} Each one you tick becomes its own game under Imported.`,
        asides
          ? ` ${asides} ${asides === 1 ? 'is' : 'are'} left unticked (a leftover missing files, a game you removed before, or one you already have), even by Select all; tick ${asides === 1 ? 'it' : 'one'} to import it too.`
          : '',
      ),
      totals,
      zipNotes(r),
      ...(r.looseErrors ?? []).map((error) => h('p', null, error)),
      misnamedNotes(r),
      h(
        'div',
        { class: 'ic-all', role: 'group', 'aria-label': 'Select' },
        h('button', { type: 'button', onclick: all(true) }, 'Select all'),
        h('button', { type: 'button', onclick: all(false) }, 'Select none'),
      ),
      (list.append(...rows), list),
      h('div', { class: 'buttons' }, h('button', { type: 'button', onclick: () => close(undefined) }, 'Cancel'), go),
    );
  });
  thumbs.close();
  return chosen;
}

/** Imports the games one at a time with `each`; how many were imported (Cancel stops after the one going). */
export async function importWithProgress(games: FoundGame[], each: (g: FoundGame) => Promise<void>): Promise<{ done: number; failed: string[] }> {
  let done = 0;
  const failed: string[] = [];
  let job: Promise<void> | undefined;
  await working(
    'Importing games',
    `Importing ${games.length} games…`,
    (signal, tell) =>
      (job = (async () => {
        for (const [i, g] of games.entries()) {
          if (signal.aborted) return;
          tell(i, games.length, `Game ${i + 1} of ${games.length}: ${g.name}`);
          try {
            await each(g);
            done++;
          } catch (e) {
            failed.push(`${g.name} (${(e as Error | null | undefined)?.message || 'Something went wrong while importing the game.'})`);
          }
        }
        tell(games.length, games.length, 'Done.');
      })()),
  );
  // Cancel closes the dialog at once; the game being saved then is finished first
  await job;
  return { done, failed };
}
