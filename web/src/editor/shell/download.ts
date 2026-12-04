// "Download": one button for a game, wherever it is shown or opened (the home page's panel,
// a game of yours' ⋯ More menu, the editor), and the chooser it opens. The chooser lists
// every way the game can leave the browser, with the visitor's own system chosen:
//
// - Windows: a program (.exe; or a .zip of it), src/export/winApp.ts;
// - Mac: an app on a disk image (.dmg; or a .zip), src/export/macApp.ts;
// - Linux: a folder with play.sh (.tar.gz), src/export/linuxApp.ts;
// - Web: the game and its player in one page (.html), exportSinglePage.ts; or a web app to
//   put on a web host (.zip), exportWebApp.ts;
// - Web player: the one page that plays game folders on a web host, with this game's folder
//   and a games.json (.zip), or the page alone (.html), exportWebPlayer.ts (docs/web-player.md);
// - DOS: the original Game-Maker files with the stand-alone player (.zip), exportDos.ts;
// - Pocket Player: the game as one file for the microSD card of the ESP32 board (.gmp), exportPocket.ts;
// - a game of yours also: its files as they are here (.zip), to keep safe or import again.
//
// Catalog DOS downloads use the built ZIP; other downloads are built in the browser when the visitor presses Download. Which games
// have the button is the caller's choice (export/downloadable.ts for the catalog's).
import './download.css';
import type { PocketContext } from '../../export/pocketLibrary';
import { download, h, modal, notice, toast } from '../core/ui';
import { plainError } from '../core/plainError';
import { downloaded } from '../../achievements';
import type { CatalogEntry, GameFiles } from '../../project/files';
import type { Companion } from '../../project/companion';
import { aboutOf, isAboutEmpty, type AboutGame } from '../../project/aboutGame';
import { exportPreviewsOf, getSection } from '../../project/companion';
import type { PlayerPatches } from '@lewismoten/gamemaker-sandbox-engine/player/patchRules';
import { REPO_URL } from '../../seo/site';
import { fetchGameZip } from '../../project/sharedZip';
import { companionCredits } from '../../assistant/chat/todo';

export { downloadButton } from './downloadButton';

export interface DownloadGame {
  title: string;
  gam: string;
  /** The game's files (fetched only once the visitor chooses). */
  files: () => Promise<GameFiles>;
  /** Names its folders and app ids; the title's slug when absent. */
  id?: string;
  author?: string;
  year?: number;
  /** An original game's box: the icons take its colors. */
  box?: { background?: string };
  /** A game of yours: its files can be downloaded as they are, too. */
  project?: boolean;
  pocketContext?: () => Promise<PocketContext>;
  /** A game of yours: remembers the one-page export's "animation and sound previews" choice with the project (project/companion.ts). */
  setPreviews?: (on: boolean) => void;
  /** A game of yours: its editor-only extras, which only the "Game files" backup carries (project/companion.ts). */
  companion?: () => Companion | undefined;
  /** Our own games: made now, presented as a 1990s release (export/fiction.ts), for the About text. */
  fiction?: string;
  /** A catalog game, for its DOS player look (an original game's player.json, dosPlayer/catalogPatches.ts); a game of yours keeps its own in `companion`. */
  entry?: CatalogEntry;
}

type DownloadKind = 'windows' | 'mac' | 'linux' | 'web' | 'player' | 'dos' | 'pocket' | 'files';

interface Choice {
  kind: DownloadKind;
  name: string;
  format: string;
  /** The second format the same choice offers. */
  alt?: string;
  line: string;
  details?: string;
}

const CHOICES: Choice[] = [
  // what plays anywhere (the web, DOS, the game's own files) first; the systems' programs after
  {
    kind: 'web',
    name: 'Web page',
    format: '.html',
    alt: '.zip',
    line: 'The game and its player in one file that opens in any browser, offline. The .zip is a web app to put on a web host.',
  },
  {
    kind: 'player',
    name: 'Web player',
    format: '.zip',
    alt: '.html',
    line: 'For your own web site: the web player, one page that plays Game-Maker game folders, with this game’s folder beside it. The .html is the player alone.',
    details: `${REPO_URL}/blob/master/docs/web-player.md`,
  },
  {
    kind: 'dos',
    name: 'DOS',
    format: '.zip',
    line: 'The original Game-Maker files with the stand-alone player, for DOSBox or a real DOS PC. Import the ZIP here to edit a copy.',
  },
  {
    kind: 'pocket',
    name: 'Pocket Player (microSD)',
    format: '.gmp',
    line: 'One file for the Pocket Player on an ESP32 “cheap yellow display” board. Copy it into the pocket folder on the board’s microSD card (FAT32), then restart the board: the game is listed with an SD tag. It plays the PC speaker sounds, not Sound Blaster sounds or music.',
    details: 'https://github.com/lewismoten/gamemaker-pocket#the-microsd-card',
  },
  { kind: 'files', name: 'Game files', format: '.zip', line: 'Your game’s files just as they are here, to keep a copy safe or import it again.' },
  {
    kind: 'windows',
    name: 'Windows',
    format: '.exe',
    alt: '.zip',
    line: 'A program to double-click, for Windows 10 and 11. It is not code-signed, so the first time choose More info → Run anyway.',
    details: '#/windows',
  },
  {
    kind: 'mac',
    name: 'Mac',
    format: '.dmg',
    alt: '.zip',
    line: 'An app for macOS 11 or later, Apple silicon or Intel. It is not notarized, so the first time open it from System Settings → Privacy & Security.',
    details: '#/mac',
  },
  {
    kind: 'linux',
    name: 'Linux',
    format: '.tar.gz',
    line: 'A folder with play.sh, which plays it in a window with WebKitGTK (or in your browser).',
    details: '#/linux',
  },
];

/**
 * Every download but DOS and the Pocket Player still plays on a web engine (a browser, or the one built into the
 * system), so it is not frozen in time the way the DOS files are.
 */
const ENGINE_CAVEAT =
  'All but DOS and the Pocket Player still need a web engine, so a future system or browser update could break them; DOS, in DOSBox, is the most future-proof.';

/** A download is being chosen or built: a second tap (a double tap, a click while it builds) does nothing instead of starting another file. */
let downloading = false;

/** The chooser, then the download. */
export async function chooseDownload(game: DownloadGame): Promise<void> {
  if (downloading) return;
  downloading = true;
  try {
    await choose(game);
  } finally {
    downloading = false;
  }
}

async function choose(game: DownloadGame): Promise<void> {
  // a ZIP shipped split (project/sharedZip.ts) has no file of its own to link to: Download joins it
  const zipUrl = !game.project && game.entry?.pack?.endsWith('.zip') && !game.entry.parts ? `./${game.entry.path}${game.entry.pack}` : undefined;
  const choices = CHOICES.filter((c) => c.kind !== 'files' || game.project);
  const picked = await modal<{ kind: DownloadKind; alt: boolean; previews: boolean }>(`Download ${game.title}`, (close) => {
    let current = choices[0];
    const go = h('button', { type: 'submit', class: 'primary' });
    const alt = h('button', { type: 'button', onclick: () => close({ kind: current.kind, alt: true, previews: previews.checked }) });
    const update = () => {
      go.textContent = `Download ${current.format}`;
      alt.hidden = !current.alt;
      const single = ['web', 'windows', 'mac', 'linux'].includes(current.kind);
      previewsRow.hidden = !single;
      if (single) void showSize();
      alt.textContent =
        current.kind === 'web' ? 'Web app (.zip)' : current.kind === 'player' ? 'Player only (.html)' : current.alt ? `Zip (${current.alt})` : '';
    };
    // the one-page export's previews: remembered per project, with what they add to the page
    const previews = h('input', { type: 'checkbox', id: 'dl-previews', 'aria-describedby': 'dl-previews-size' });
    previews.checked = exportPreviewsOf(game.project ? game.companion?.() : undefined);
    const previewsSize = h('span', { class: 'hint', id: 'dl-previews-size' });
    const previewsRow = h(
      'div',
      { class: 'dl-previews' },
      previews,
      h('label', { for: 'dl-previews' }, 'Include animation and sound previews'),
      ' ',
      previewsSize,
    );
    previews.addEventListener('change', () => game.setPreviews?.(previews.checked));
    let sized = false;
    const showSize = async () => {
      if (sized) return;
      sized = true;
      previewsSize.textContent = 'Working out the page size…';
      try {
        await new Promise((r) => setTimeout(r, 50));
        const [files, { insideGame }] = await Promise.all([game.files(), import('../../export/insideGame')]);
        const { previewBytes } = insideGame(files.entries(), { title: game.title, previews: true });
        const mb = (n: number) => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);
        previewsSize.textContent = previewBytes ? `They add about ${mb(previewBytes)} to the page.` : 'This game has none, so the page is the same size.';
      } catch {
        previewsSize.textContent = '';
      }
    };
    // each choice's description, shown once under the grid for the chosen one
    const detail = h('p', { class: 'dl-line', id: 'dl-detail', 'aria-live': 'polite' });
    const describe = (c: Choice): (Node | string)[] => [
      c.line,
      ...(c.kind === 'dos' && zipUrl
        ? [' ', h('a', { href: zipUrl, download: game.entry!.pack, 'aria-label': `Permanent ZIP link for ${game.title}` }, 'Permanent ZIP link')]
        : []),
      ...(c.details
        ? [
            ' ',
            h(
              'a',
              {
                href: c.details,
                ...(c.details.startsWith('http') ? { target: '_blank', rel: 'noopener' } : { onclick: () => close(undefined) }),
                'aria-label': `More details about the ${c.name} download`,
              },
              'More details →',
            ),
          ]
        : []),
    ];
    const show = () => detail.replaceChildren(...describe(current));
    const rows = choices.map((c) => {
      const id = `dl-${c.kind}`;
      const radio = h('input', {
        type: 'radio',
        name: 'download',
        id,
        value: c.kind,
        checked: c === current,
        autofocus: c === current,
        'aria-describedby': 'dl-detail',
        onchange: () => {
          current = c;
          update();
          show();
        },
      });
      const row = h(
        'div',
        { class: 'dl-choice' },
        radio,
        h('label', { for: id }, h('span', { class: 'dl-name' }, c.name), ' ', h('span', { class: 'dl-format' }, c.alt ? `${c.format} or ${c.alt}` : c.format)),
      );
      // the whole card chooses
      row.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('a, input')) return;
        radio.checked = true;
        radio.dispatchEvent(new Event('change'));
      });
      return row;
    });
    update();
    show();
    return h(
      'form',
      {
        method: 'dialog',
        class: 'download-chooser',
        onsubmit: (e: Event) => {
          e.preventDefault();
          close({ kind: current.kind, alt: false, previews: previews.checked });
        },
      },
      h('fieldset', null, h('legend', null, 'Download it for'), h('div', { class: 'dl-grid' }, ...rows)),
      detail,
      previewsRow,
      h('p', { class: 'meta' }, `Downloads play offline and save on that computer. ${ENGINE_CAVEAT}`),
      h('div', { class: 'buttons' }, h('button', { type: 'button', onclick: () => close(undefined) }, 'Cancel'), alt, go),
    );
  });
  if (picked) await build(game, picked.kind, picked.alt, picked.previews);
}

/** The game's DOS player customizations (dosPlayer/), which the DOS, web-page and native exports show: a catalog game's own, or yours from its companion. */
/** The About text's note: an original game's fiction note, and the assistant credits of a game of yours (assistant/chat/todo.ts). */
function aboutNote(game: DownloadGame): string | undefined {
  const credits = game.project ? companionCredits(game.companion?.(), game.gam) : [];
  return [game.fiction, ...credits].filter(Boolean).join('\n') || undefined;
}

async function gamePatches(game: DownloadGame): Promise<PlayerPatches> {
  if (game.entry) return (await import('../../dosPlayer/catalogPatches')).catalogPatches(game.entry);
  return (await import('../../dosPlayer/playerRecord')).companionPatches(game.companion?.(), game.gam);
}

/** An imported 3.00 player's own bytes, which the DOS download writes back (none for a catalog game). */
/** An imported player's About lines and first build for the web-page and native downloads (only those, never the companion). */
async function gameAbout(game: DownloadGame) {
  if (game.entry) return undefined;
  const { companionOrigin, playerAbout } = await import('../../dosPlayer/playerOrigin');
  return playerAbout(companionOrigin(game.companion?.(), game.gam));
}

async function gameKept(game: DownloadGame) {
  if (game.entry) return undefined;
  const { companionOrigin, keptParts } = await import('../../dosPlayer/playerOrigin');
  return keptParts(companionOrigin(game.companion?.(), game.gam));
}

/** "About this game" and the version of a game of yours, for FILE_ID.DIZ and the web page's credits (project/aboutGame.ts). */
async function aboutOptions(game: DownloadGame): Promise<{ about?: AboutGame; version?: string }> {
  const c = game.project ? game.companion?.() : undefined;
  if (!c) return {};
  const about = aboutOf(c);
  return isAboutEmpty(about) ? {} : { about, version: typeof c.gameVersion === 'string' ? c.gameVersion : undefined };
}

/** The one-page export's previews choice: what the dialog's box said, else the project's saved preference. */
const previewsOption = (game: DownloadGame, chosen?: boolean): { previews: boolean } => ({
  previews: chosen ?? exportPreviewsOf(game.project ? game.companion?.() : undefined),
});

/** The options the native downloads share. */
async function nativeOptions(game: DownloadGame, files: GameFiles, previews?: boolean) {
  const [{ exportSinglePage }, { slug }, mac, audio] = await Promise.all([
    import('../../export/exportSinglePage'),
    import('../../export/exportWebApp'),
    import('../../export/macApp'),
    import('../../export/recordedAudio'),
  ]);
  const { html } = await exportSinglePage(files, {
    title: game.title,
    gam: game.gam,
    fiction: aboutNote(game),
    player: await gamePatches(game),
    playerAbout: await gameAbout(game),
    ...(await aboutOptions(game)),
    ...previewsOption(game, previews),
  });
  return {
    title: game.title,
    id: game.id ?? slug(game.title),
    html,
    author: game.author,
    year: game.year,
    fiction: aboutNote(game),
    picture: mac.iconPicture(files, game.gam),
    audio: audio.recordedAudioNotice(audio.recordedClips(files)),
    colors: mac.boxColors(game.box),
  };
}

/** What the keys and counters mean (button labels on the board): a catalog game's controls.json, or yours from the companion. */
function pocketControls(game: DownloadGame) {
  const c = game.project ? game.companion?.() : undefined;
  const v: unknown = game.entry?.controls ?? (c ? getSection<unknown>(c, game.gam, 'controls', undefined) : undefined);
  return v && typeof v === 'object' ? (v as { keys?: Record<string, { short: string }>; counters?: Record<string, string> }) : undefined;
}

const NAMES: Record<DownloadKind, string> = {
  windows: 'Windows program',
  mac: 'Mac app',
  linux: 'Linux download',
  web: 'web page',
  player: 'web player',
  dos: 'DOS game',
  pocket: 'Pocket Player file',
  files: 'game files',
};

/** Closes the "Building…" notice once the build is over (saved or failed). */
let closeBuilding: (() => void) | undefined;
/** Closes the last build's kept message (a failure, or what the Pocket Player leaves out) when the next build starts. */
let closeKept: (() => void) | undefined;

async function build(game: DownloadGame, kind: DownloadKind, alt: boolean, previews?: boolean): Promise<void> {
  closeKept?.();
  closeKept = undefined;
  closeBuilding = notice(`Building the ${kind === 'web' && alt ? 'web app' : NAMES[kind]} of ${game.title}…`, 'info', { persistent: true });
  try {
    if (kind === 'dos' && !game.project && game.entry?.pack?.endsWith('.zip')) {
      const response = await fetchGameZip(game.entry);
      if (!response.ok) throw new Error('Could not download the game archive. Please try again.');
      const stem = game.gam.replace(/\.gam$/i, '');
      save(
        `${stem}-dos.zip`,
        new Uint8Array(await response.arrayBuffer()),
        'application/zip',
        `In DOSBox, run ${stem.toUpperCase()}.EXE from the unzipped folder.`,
      );
      return downloaded('dos');
    }
    if (kind === 'player' && alt) {
      const { fetchWebPlayer } = await import('../../export/exportWebPlayer');
      save('web-player.html', await fetchWebPlayer(), 'text/html', 'Put it beside Game-Maker game folders on a web host.');
      return downloaded('web');
    }
    const saved = await game.files();
    // the author's version lettered on the menu picture, when they asked: not in their own backup (project/composeFiles.ts)
    const files =
      game.project && kind !== 'files' && game.companion?.()?.showVersion
        ? (await import('../../project/composeFiles')).composeFiles(saved, game.companion())
        : saved;
    if (kind === 'windows') {
      const win = await import('../../export/winApp');
      const [o, player] = await Promise.all([nativeOptions(game, files, previews), win.preferredArch().then((a) => win.fetchWinPlayer(a))]);
      const name = win.exeName(game.title);
      if (alt)
        save(name.replace(/\.exe$/, '.zip'), await win.winExeZip({ ...o, player }), 'application/zip', 'Unzip it, then double-click the program to play.');
      else save(name, await win.winExe({ ...o, player }), 'application/vnd.microsoft.portable-executable', 'Double-click it to play.');
    } else if (kind === 'mac') {
      const mac = await import('../../export/macApp');
      const [o, player] = await Promise.all([nativeOptions(game, files, previews), mac.fetchMacPlayer()]);
      const base = mac.appName(game.title).replace(/\.app$/, '');
      if (alt) save(`${base}.zip`, await mac.macAppZip({ ...o, player }), 'application/zip', 'Unzip it and move the app to Applications.');
      else save(`${base}.dmg`, await mac.macAppDmg({ ...o, player }), 'application/x-apple-diskimage', 'Open it and drag the game to Applications.');
    } else if (kind === 'linux') {
      const linux = await import('../../export/linuxApp');
      const [o, players] = await Promise.all([nativeOptions(game, files, previews), linux.fetchLinuxPlayers()]);
      save(
        `${linux.folderName(game.title)}.tar.gz`,
        await linux.linuxTarGz({ ...o, players }),
        'application/gzip',
        'Extract it, then run play.sh in the folder.',
      );
    } else if (kind === 'web' && alt) {
      const { name, zip } = await (
        await import('../../export/exportWebApp')
      ).exportWebApp(files, {
        title: game.title,
        gam: game.gam,
        fiction: aboutNote(game),
        player: await gamePatches(game),
        playerAbout: await gameAbout(game),
      });
      save(name, zip, 'application/zip', 'Unzip it onto any static web host.');
    } else if (kind === 'web') {
      const { name, html } = await (
        await import('../../export/exportSinglePage')
      ).exportSinglePage(files, {
        title: game.title,
        gam: game.gam,
        fiction: aboutNote(game),
        player: await gamePatches(game),
        playerAbout: await gameAbout(game),
        ...(await aboutOptions(game)),
        ...previewsOption(game, previews),
      });
      save(name, html, 'text/html', 'Open it in any browser to play, no internet needed.');
    } else if (kind === 'player') {
      const { name, zip } = await (await import('../../export/exportWebPlayer')).exportWebPlayer(files, game);
      save(name, zip, 'application/zip', 'Unzip it onto any web host, then open index.html there.');
    } else if (kind === 'dos') {
      const { name, zip, exe } = await (
        await import('../../export/exportDos')
      ).exportDos(files, {
        title: game.title,
        gam: game.gam,
        player: await gamePatches(game),
        kept: await gameKept(game),
        ...(await aboutOptions(game)),
      });
      save(name, zip, 'application/zip', `In DOSBox, run ${exe} from the unzipped folder.`);
    } else if (kind === 'pocket') {
      const { pocketCategory } = await import('../../export/pocketLibrary');
      const library = game.pocketContext
        ? await game.pocketContext()
        : game.entry
          ? {
              uid: `catalog:${game.entry.id}`,
              ...pocketCategory(
                game.entry.id,
                game.entry.series ?? ((await import('../../project/files')).isSandboxGame(game.entry) ? 'sandbox' : undefined),
                game.entry.kind,
              ),
            }
          : undefined;
      const { name, bytes, notes } = await (
        await import('../../export/exportPocket')
      ).exportPocket(files, {
        title: game.title,
        gam: game.gam,
        id: game.project ? library?.uid.replace(/^project:/, '') : game.id,
        controls: pocketControls(game),
        library,
      });
      save(
        name,
        bytes,
        'application/octet-stream',
        ['Copy it into the pocket folder on the microSD card, then restart the board.', ...notes].join(' '),
        notes.length > 0,
      );
      return; // no achievement of its own
    } else {
      const [{ createZip }, { backupEntries }] = await Promise.all([import('@lewismoten/gamemaker-sandbox-archives/zip'), import('../../project/companion')]);
      const zip = await createZip(backupEntries(files, game.gam, game.companion?.()));
      save(`${game.gam.replace(/\.gam$/i, '')}.zip`, zip, 'application/zip', 'Import it here again whenever you like.');
    }
    // the web player counts as a web download (achievements' export-web)
    downloaded(kind === 'player' ? 'web' : kind);
  } catch (e) {
    closeBuilding?.();
    // kept until dismissed: a failure can list several things to change (a Pocket Player refusal), more than a fading toast leaves time for
    closeKept = notice(plainError(e), 'error', { persistent: true });
  } finally {
    closeBuilding?.();
    closeBuilding = undefined;
  }
}

/** `keep`: the message reports what the download leaves out, so it stays until dismissed. */
function save(name: string, data: Uint8Array | string, type: string, next: string, keep = false): void {
  download(name, data, type);
  closeBuilding?.();
  closeBuilding = undefined;
  if (keep) closeKept = notice(`Saved ${name}. ${next}`, 'info', { persistent: true });
  else toast(`Saved ${name}. ${next}`, 'info', { repeat: true });
}
