// Starting a game from the home page: a new game (from the starter, see starter.ts, empty, or
// described to your AI and built by the Assistant, assistant/chat/homeDescribe.ts), or one
// imported from a folder, zip, single-page export or dropped files. Files from the CD's
// shareware games are recognized by the .gam file's CRC-32. Loaded when first used (home.ts
// picks the files, or reads the drop, first).
import { h, toast, modal, notice } from '../core/ui';
import { Project } from '../core/project';
import { starterProject } from './starter';
import { beginFirstSteps } from './firstSteps';
import { loadCatalog, type CatalogEntry, type GameFiles } from '../../project/files';
import {
  GameReader,
  gameFromFiles,
  scanFile,
  scanImport,
  type FoundGame,
  type ReadGame,
  type ScanFile,
  type ScanReport,
} from '@lewismoten/gamemaker-sandbox-archives/scan';
import * as chooser from './importChooser';
import { openImportPanel, pickedLabel, type ImportPanel } from './importPanel';
import { markBatch, newBatch } from './importBatch';
import { looksLikeGamePieces } from './importLoose';
import { alreadyHave, heldText } from '../../imported/alreadyHave';
import type { HomeNav } from './home';
import { playLink, showNotice } from './homeCards';
import { setImported } from './homeOrigin';
import { recordImport } from '../../imported/importHistory';
import { listProjects } from '../../project/storage';
import { takeCompanion } from '../../project/companion';
import { takeFileIdDiz } from '../../project/importDiz';
import { openingFields } from '../tools/opening/openingFields';
import type { OpeningStyle } from '../tools/opening/openingIntros';
import { fingerprintOf, fingerprintOfFiles, type Fingerprint } from '../../imported/fingerprint';
import { noteImport } from '../../imported/noteMoves';
import { removedGames, removedMatch, type RemovedGame } from '../../imported/removedGames';
import { starsText } from '../../imported/ratings';

// The three starts' descriptions: on the cards, and as their tooltips (a phone's cards show two lines).
const READY_TEXT = 'A first level with scenery, monsters, a hero and sounds from the CD library, to change as you like.';
const EMPTY_TEXT = 'Just a title and an ending. Add every file yourself.';
const DESCRIBE_TEXT =
  'Say what the game should be, and your own AI (Ollama or OpenAI) builds a first level from the starter, play-tests it and says what to add next.';

let closeNewGameProblems: (() => void) | undefined;

export async function newGame(nav: HomeNav): Promise<void> {
  const opening = openingFields();
  const choice = await modal<{ name: string; start: 'starter' | 'empty' | 'describe'; opening: { style: OpeningStyle; name: string } }>('New game', (close) => {
    const input = h('input', {
      type: 'text',
      value: 'My Game',
      required: true,
      autofocus: true,
      onfocus: (e: Event) => (e.target as HTMLInputElement).select(),
    });
    const go = (start: 'starter' | 'empty' | 'describe') => {
      const o = input.reportValidity() && opening.value();
      if (o) close({ name: input.value.trim(), start, opening: o });
    };
    return h(
      'form',
      { class: 'stack', onsubmit: (e: Event) => (e.preventDefault(), go('starter')) },
      h('label', null, 'Title (shown on the menu screen)', input),
      opening.el,
      h(
        'div',
        { class: 'start-choices' },
        h('button', { type: 'submit', class: 'start-choice primary', title: READY_TEXT }, h('strong', null, '▶ Ready to play'), h('small', null, READY_TEXT)),
        h(
          'button',
          { type: 'button', class: 'start-choice', title: EMPTY_TEXT, onclick: () => go('empty') },
          h('strong', null, '◻ Empty'),
          h('small', null, EMPTY_TEXT),
        ),
        h(
          'button',
          { type: 'button', class: 'start-choice start-describe', title: DESCRIBE_TEXT, onclick: () => go('describe') },
          h('strong', null, h('span', { 'aria-hidden': 'true' }, '✦ '), 'Describe it to your AI…'),
          h('small', null, DESCRIBE_TEXT),
        ),
      ),
    );
  });
  if (!choice?.name) return;
  // the description (and AI setup, if there is none yet), from the Assistant, loaded only now
  const ai = choice.start === 'describe' ? await import('../../assistant/chat/homeDescribe') : undefined;
  const described = ai && (await ai.askDescription());
  if (ai && !described) return;
  const wantsStarter = choice.start !== 'empty';
  const starter = wantsStarter ? await starterProject(choice.name).catch(() => undefined) : undefined;
  const p = starter ?? Project.create(choice.name);
  const problems: string[] = [];
  const { style, name } = choice.opening;
  if (style !== 'none' || name) {
    // the cards are drawn with the Scene maker's renderer, loaded only now
    const { applyOpening } = await import('../tools/opening/openingCards');
    const game = p.game();
    // part of making the game, not one of the designer's changes: no "changed a file" achievement
    const told = p.files.onChange;
    p.files.onChange = undefined;
    let noSting: boolean;
    try {
      ({ noSting } = await applyOpening(p, game.scenes[0], game.scenes, style, name));
      p.saveGame(game);
    } finally {
      p.files.onChange = told;
    }
    // the First steps compare against the game as it starts, opening and all
    if (starter && choice.start === 'starter') beginFirstSteps(p);
    if (noSting) problems.push('The opening could not be loaded (offline?). Add it later from the start scene’s 🎬 Opening sting….');
  }
  const noStarter = wantsStarter && !starter;
  // one New game warning at a time, on the page rather than in whichever dialog happens to be open
  closeNewGameProblems?.();
  closeNewGameProblems = undefined;
  try {
    await p.saveNow();
  } catch (e) {
    const why = (e as Error | null | undefined)?.message || 'Something went wrong while saving it.';
    const starterNote = noStarter ? ['The CD starter level was also unavailable.'] : [];
    closeNewGameProblems = notice([`“${p.name}” could not be saved. ${why}`, ...starterNote, ...problems].join(' '), 'error', { persistent: true, page: true });
    return;
  }
  if (noStarter) problems.push(`The CD starter level was unavailable. “${p.name}” was created without a first level.`);
  if (problems.length > 1) closeNewGameProblems = notice(problems.join(' '), 'error', { persistent: true, page: true });
  else if (problems.length) toast(problems[0], 'error');
  if (ai && described) ai.buildWhenOpened(p.id, described);
  nav.openProject(p.id);
}

/** Files to import; an exported web page's (or one game of a folder holding several) bring their title and .gam file. */
type Imported = ReadGame;

/** The CD shareware game these files are, if any (matched by the .gam file's CRC-32). */
export async function sharewareMatch(files: GameFiles): Promise<CatalogEntry | undefined> {
  const shareware = await sharewareByCrc();
  if (!shareware.size) return undefined;
  const { crc32 } = await import('@lewismoten/gamemaker-sandbox-archives/zip');
  return files
    .byExtension('gam')
    .map((n) => shareware.get(crc32(files.get(n)!)))
    .find(Boolean);
}

/** The CD shareware games, by their .gam files' CRC-32s. */
async function sharewareByCrc(): Promise<Map<number, CatalogEntry>> {
  const shareware = (await loadCatalog().catch(() => [] as CatalogEntry[])).filter((g) => g.kind === 'shareware' && !g.original && g.gamCrc !== undefined);
  return new Map(shareware.map((g) => [g.gamCrc!, g]));
}

/** Saves imported files as a project listed under Imported; what its player's patches said, if anything. */
async function saveImported({ files, name, gam, players }: Imported): Promise<{ project: Project; note?: string; madeGam: boolean }> {
  // a hand-edited player (or one that renamed the files' extensions): read before the .gam is looked for
  const player = players.length ? (await import('@lewismoten/gamemaker-sandbox-archives/project/importPlayer')).adoptPlayer(files, players) : undefined;
  // a backup's editor-only extras (<game>.GMX) go back beside the files, not among them
  const companion = takeFileIdDiz(files, takeCompanion(files));
  const madeGam = !files.mainGame();
  const p = Project.fromFiles(files, name, undefined, companion);
  if (gam && files.has(gam)) p.gam = gam;
  if (player) {
    const [{ playerRecord, PLAYER_SECTION }, { ORIGIN_SECTION }] = await Promise.all([
      import('../../dosPlayer/playerRecord'),
      import('../../dosPlayer/playerOrigin'),
    ]);
    if (Object.keys(player.patches).length) p.setExtras(p.gam, PLAYER_SECTION, playerRecord(player.patches));
    // which build it came from and what its author changed, read-only (the Player file shows it)
    p.setExtras(p.gam, ORIGIN_SECTION, player.origin);
  }
  await p.saveNow().catch((e: unknown) => {
    if ((e as Error | null | undefined)?.message) throw e;
    throw new Error('Something went wrong while saving the game.');
  });
  // listed under Imported, apart from the games made here (⋯ More can move it to My games)
  setImported(p.id, true);
  return { project: p, note: player?.message || undefined, madeGam };
}

/** Where an imported game came from and its fingerprint, kept with its rating and note (imported/). */
interface Origin {
  source: string;
  fingerprint: Fingerprint;
  /** where identical copies of the game were found and left out (importScan.ts sameGamesOnce) */
  alsoIn?: string[];
}

const originOf = (g: FoundGame): Origin => ({ source: g.from || 'the files picked', fingerprint: fingerprintOf(g), alsoIn: g.alsoIn });

/** "A second copy in goat-copy/ was the same game, so only one was imported." */
function copiesLeftOut(places: string[]): string {
  const where = places.join(', ');
  return places.length === 1
    ? `A second copy in ${where} was the same game, so only one was imported.`
    : `${places.length} more copies (${where}) were the same game, so only one was imported.`;
}

/** "Previously removed (★★☆☆☆, your note: Too hard)" */
function removedBefore(r: RemovedGame): string {
  const note = r.note?.trim();
  const short = note && note.length > 80 ? `${note.slice(0, 79)}…` : note;
  const what = [r.rating ? starsText(r.rating) : 'unrated', short && `your note: ${short}`].filter(Boolean).join(', ');
  return `Previously removed (${what})`;
}

/** Where the games came from, for the history: "games.zip", or "games.zip and 2 more places". */
function sourcesText(games: FoundGame[]): string {
  const places = [...new Set(games.map((g) => g.from.split(' › ')[0].replace(/\/$/, '') || 'the files picked'))];
  return places.length > 1 ? `${places[0]} and ${places.length - 1} more ${places.length === 2 ? 'place' : 'places'}` : (places[0] ?? 'the files picked');
}

/** `missing`: how many files the game's .gam names that were not among those given. */
async function importFiles(nav: HomeNav, imported: Imported, origin: Origin, missing = 0, panel?: ImportPanel, onAdded?: () => void): Promise<void> {
  const { files } = imported;
  if (!files.size) return panel?.end();
  const shareware = await sharewareMatch(files);
  panel?.signal.throwIfAborted();
  if (shareware) {
    panel?.end();
    // Shareware is copyrighted by its author: play it as released, but don't open it for editing.
    await modal(`${shareware.title} is shareware`, (close) => [
      h(
        'p',
        null,
        `These files are the shareware game “${shareware.title}”. Shareware games can be played here exactly as their authors released them, but not edited or exported.`,
      ),
      h(
        'div',
        { class: 'buttons' },
        h('button', { onclick: () => (close(undefined), void showNotice(shareware)) }, 'Shareware notice'),
        h('button', { onclick: () => close(undefined) }, 'Cancel'),
        h('a', { href: playLink(shareware.id) }, h('button', { class: 'primary' }, '▶ Play it')),
      ),
    ]);
    return;
  }
  const had = alreadyHave(origin.fingerprint);
  await panel?.step('Opening', 'saving the game, then opening it');
  panel?.signal.throwIfAborted();
  panel?.beginSave();
  const { project: p, note, madeGam } = await saveImported(imported);
  noteImport(p.id, origin.source, origin.fingerprint);
  recordImport({ at: Date.now(), source: origin.source, added: 1, skipped: 0, failed: [] });
  // what is wrong with the game is said whether it opens or the visitor stayed in the library
  if (madeGam) toast('These files had no game file (.gam), so a new one was made for them.');
  if (note) toast(note);
  if (origin.alsoIn?.length) toast(copiesLeftOut(origin.alsoIn));
  if (missing) {
    const these = `${missing} ${missing === 1 ? 'file' : 'files'}`;
    toast(
      `${p.name} names ${these} that weren’t in what you gave, so parts of it will be missing or won’t play. Was the rest of the game left behind?`,
      'error',
    );
  }
  if (panel?.stayInLibrary || panel?.signal.aborted) {
    panel.end();
    onAdded?.();
    return;
  }
  toast(
    `Opened ${p.name} (${files.size} ${files.size === 1 ? 'file' : 'files'}). It is listed under Imported.${had ? ' You already had a copy of this game, so this is a second one; delete either from its ⋯ More menu.' : ''}`,
  );
  panel?.end();
  nav.openProject(p.id);
}

/** Imports the games found that the visitor ticks, each as its own project. */
async function importChosen(report: ScanReport, given: ScanFile[], onAdded?: () => void): Promise<void> {
  const shareware = await sharewareByCrc();
  const sharewareOf = (g: FoundGame) => g.gamCrcs.map((c) => shareware.get(c)).find(Boolean);
  const { chooseGames, importWithProgress } = chooser;
  const records = removedGames();
  const names = new Map((await listProjects().catch(() => [])).map((p) => [p.id, p.name]));
  const chosen = await chooseGames(
    report,
    (g) => (sharewareOf(g) ? 'shareware: play it from the CD tab' : undefined),
    new GameReader(given),
    (g) => {
      const was = removedMatch(fingerprintOf(g), records);
      return (was && removedBefore(was)) || heldText(fingerprintOf(g), (id) => names.get(id));
    },
  );
  if (!chosen?.length) return;
  const reader = new GameReader(given);
  const batch = newBatch();
  let repeats = 0;
  const { done, failed } = await importWithProgress(chosen, async (g) => {
    const { source, fingerprint } = originOf(g);
    const held = alreadyHave(fingerprint);
    const { project } = await saveImported(await reader.read(g));
    markBatch([project.id], batch);
    // its source and fingerprint; one removed before takes back its rating and note
    noteImport(project.id, source, fingerprint);
    if (held) repeats++;
  });
  onAdded?.();
  if (!done && !failed.length) return;
  // left out as already held: found, same game as one in this browser, and not ticked
  const taken = new Set(chosen);
  const skipped = report.games.filter((g) => !taken.has(g) && alreadyHave(fingerprintOf(g))).length;
  recordImport({
    at: Date.now(),
    source: sourcesText(report.games),
    added: done,
    skipped,
    // a zip that could not be read is listed in the chooser; kept here too, once that is closed
    failed: [...unreadZips(report), ...failed],
    ...(done + failed.length < chosen.length ? { canceled: true } : {}),
  });
  const games = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`;
  const canceled = done + failed.length < chosen.length;
  // what came in, with a way to take it all back out
  const again = await modal<boolean>(canceled ? 'Import canceled' : 'Imported', (close) => [
    h(
      'p',
      null,
      `${canceled ? 'Canceled: imported' : 'Imported'} ${done === chosen.length ? games(done) : `${done} of ${games(chosen.length)}`}. ${done === 1 ? 'It is' : 'They are'} listed under Imported.${repeats ? ` ${repeats} of them ${repeats === 1 ? 'was a game' : 'were games'} you already had, so you now hold ${repeats === 1 ? 'a second copy' : 'second copies'}.` : ''}${skipped ? ` ${skipped === 1 ? 'A game you already had was' : `${skipped} games you already had were`} left out.` : ''}`,
    ),
    failed.length
      ? h('details', { class: 'ic-notes' }, h('summary', null, `Not imported (${failed.length})`), h('ul', null, ...failed.map((f) => h('li', null, f))))
      : null,
    h(
      'div',
      { class: 'buttons' },
      done ? h('button', { type: 'button', onclick: () => close(true) }, 'Remove the ones from this import') : null,
      h('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => close(false) }, 'OK'),
    ),
  ]);
  if (again) await (await import('./importRemove')).removeImported(() => onAdded?.(), batch);
}

/**
 * Imports what was given: a one-page export, else the games found in its folders and zips
 * (importScan.ts). One game opens as it always has; several are listed to pick from; files
 * with no game make a new one around them, and zips with no game say so.
 */
async function importGiven(nav: HomeNav, given: ScanFile[], list: File[], source: string, onAdded?: () => void, panel?: ImportPanel): Promise<void> {
  if (!given.length) return panel?.end();
  // A page made by "Export as one web page" carries the whole game inside it.
  if (list.some((f) => /\.html?$/i.test(f.name))) {
    const { gameFromPageFiles } = await import('../../project/importPage'); // loaded with the first import, not the home page
    await panel?.step('Reading', 'the web page');
    panel?.signal.throwIfAborted();
    // a page that can't be read, or has no game, stops the import with its reason (guarded shows and keeps it)
    const page = await gameFromPageFiles(list, panel?.signal);
    panel?.signal.throwIfAborted();
    const name = list.find((f) => /\.html?$/i.test(f.name))!.name;
    if (!page) throw new Error(`${name} has no game in it. Only a page made by Download → Web page can be imported.`);
    panel?.confirmGame();
    return importFiles(
      nav,
      { files: page.files, players: [], name: page.title, gam: page.gam },
      { source: name, fingerprint: fingerprintOfFiles(Object.fromEntries(page.files.entries())) },
      0,
      panel,
      onAdded,
    );
  }
  const report = panel
    ? await scanImport(given, {
        signal: panel.signal,
        onProgress: (done, total, path) => void (path && panel.step('Reading', path, done, total)),
        onStep: (step, path) => void panel.step(step === 'unpack' ? 'Unpacking' : 'Finding the game', path),
      })
    : await chooser.scanWithProgress(given);
  panel?.signal.throwIfAborted();
  if (!report) return panel?.end();
  // one game opens as it always has, unless it is already held or was removed before: then it is listed, unticked, to say so
  // (and listed too beside a zip that could not be read, so that is said rather than dropped)
  const one = report.games.length === 1 && report.games[0];
  if (one && !report.looseErrors?.length && !report.badZips.length && !removedMatch(fingerprintOf(one)) && !alreadyHave(fingerprintOf(one))) {
    panel?.confirmGame();
    const read = await new GameReader(given).read(one, (done, total, path) => panel?.step('Extracting', path.split('/').pop(), done, total), panel?.signal);
    return importFiles(nav, read, originOf(one), one.missing, panel, onAdded);
  }
  if (report.games.length) {
    panel?.end();
    return importChosen(report, given, onAdded);
  }
  if (report.looseErrors?.length) {
    panel?.end();
    return nothingFound(report, source);
  }
  // no .gam anywhere: loose files (no zips) still make a new game around them, as they always have
  const files = await gameFromFiles(report.loose, undefined, panel?.signal);
  if (!report.zips && files.files.size && looksLikeGamePieces(report.loose.map((f) => f.path)))
    return importFiles(
      nav,
      files,
      { source: 'the files picked', fingerprint: fingerprintOfFiles(Object.fromEntries(files.files.entries())) },
      0,
      panel,
      onAdded,
    );
  panel?.signal.throwIfAborted();
  panel?.end();
  return nothingFound(report, source);
}

/** Zips that could not be read, one line each: "games/old.zip: It is not a zip file.". */
const unreadZips = (r: ScanReport): string[] => r.badZips.map((z) => `${z.path}: ${z.error}`);

/** Says no game was found; what could not be read (a damaged zip, colliding names) is kept in Import history too. */
async function nothingFound(report: ScanReport, source: string): Promise<void> {
  const reasons = [...unreadZips(report), ...(report.looseErrors ?? [])];
  if (reasons.length) recordFailure(source, ...reasons);
  await chooser.showNothingFound(report);
}

/** Opens the files picked on the home page; `onAdded` is told when several games were imported at once. */
export async function importPicked(nav: HomeNav, list: File[], onAdded?: () => void, panel?: ImportPanel): Promise<void> {
  const label = pickedLabel(list.map((f) => f.name));
  panel ??= openImportPanel(label);
  if (!panel) return;
  await guarded(
    panel,
    label,
    importGiven(
      nav,
      list.map((f) => scanFile(f)),
      list,
      label,
      onAdded,
      panel,
    ),
  );
}

/** A failed import, kept in Import history so it can still be read after its panel, dialog or toast is gone. */
function recordFailure(source: string, ...reasons: string[]): void {
  recordImport({ at: Date.now(), source, added: 0, skipped: 0, failed: reasons });
}

/** Ends the panel when the import does: a failure is shown in it (and kept in Import history), and Cancel is not one. */
async function guarded(panel: ImportPanel, source: string, work: Promise<void>): Promise<void> {
  try {
    await work;
  } catch (e) {
    if (panel.signal.aborted) return;
    const reason = (e as Error | null | undefined)?.message || 'Something went wrong while reading the file.';
    recordFailure(source, reason);
    panel.fail(reason);
    return;
  }
  panel.end();
}

/** Opens what was dropped: the drop's entries (folders walked, keeping their paths), or its files when it has none. */
export async function importDropped(nav: HomeNav, entries: FileSystemEntry[], files: File[], onAdded?: () => void, panel?: ImportPanel): Promise<void> {
  const label = pickedLabel([...entries.map((e) => e.name), ...(entries.length ? [] : files.map((f) => f.name))]);
  panel ??= openImportPanel(label);
  if (!panel) return;
  const shown = panel;
  await guarded(shown, label, walkAndImport());
  async function walkAndImport(): Promise<void> {
    const collected: File[] = [];
    const given: ScanFile[] = [];
    const walk = async (entry: FileSystemEntry): Promise<void> => {
      if (entry.isFile) {
        const f = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
        collected.push(f);
        given.push(scanFile(f, entry.fullPath));
      } else if (entry.isDirectory) {
        const reader = (entry as FileSystemDirectoryEntry).createReader();
        for (;;) {
          const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
          if (!batch.length) break;
          for (const e of batch) await walk(e);
        }
      }
    };
    if (entries.length) for (const e of entries) await walk(e);
    else for (const f of files) (collected.push(f), given.push(scanFile(f)));
    await importGiven(nav, given, collected, label, onAdded, shown);
  }
}
