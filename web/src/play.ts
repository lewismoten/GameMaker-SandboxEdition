// play.html: full-window player.
//   play.html?game=<id>   a game from ./games/ (the CD's gameware and shareware, the new games)
//   play-<id>.html         the same, the game named by the page (<meta name="gm:game">)
//   play.html?project=<id> a project from the editor (IndexedDB)
//   exported web apps     ./game/manifest.json lists the bundled game files
//   &autoplay (or ?autoplay) starts the game without its click-to-play screen (the catalog's
//   ▶ Play links have it); sound comes on at the first click or key if the browser held it back
import { mountPlayer } from './player/player';
import { unlock } from '@lewismoten/gamemaker-sandbox-engine/audio/context';
import { watchForUpdates } from './devReload';
import { watchErrors } from './errorNotice/watch';
import { GameFiles, loadCatalogList, withDetails, type CatalogEntry } from './project/files';
import { isStarterGame } from './project/starter';
import { streamHostedGame } from './project/streamGame';
import { loadProject, loadSaveData } from './project/storage';
import { markUsed } from './project/projectUse';
import { registerServiceWorker } from './offline';
import { OfflineMissingError } from './offline/availability';
import { playAchievements } from './achievements';
import { playSaves } from './achievements/playSaves';
import { catalogPatches } from './dosPlayer/catalogPatches';
import { companionPatches } from './dosPlayer/playerRecord';
import type { PlayerPatches } from '@lewismoten/gamemaker-sandbox-engine/player/patchRules';
import type { PlayerAbout } from '@lewismoten/gamemaker-sandbox-engine/engine/playerLook';
import { companionOrigin, playerAbout } from './dosPlayer/playerOrigin';

interface BundleManifest {
  id: string;
  title: string;
  gam: string;
  files: string[];
}

const root = document.querySelector<HTMLElement>('#player')!;
/** A game's own page (play-<id>.html) names its game; its title is already the right one. */
const pageGame = document.querySelector<HTMLMetaElement>('meta[name="gm:game"]')?.content || null;
document.documentElement.style.cssText = 'height:100%;background:#000';
document.body.style.cssText = 'margin:0;height:100%;background:#000';
root.style.cssText = 'width:100%;height:100%';
const autoplay = /^(|1|true|yes|on)$/i.test(new URLSearchParams(location.search).get('autoplay') ?? 'off');

/** Sound waits for the visitor's first click or key when the browser allows no sooner. */
function unlockOnFirstTouch(): void {
  const go = () => {
    unlock();
    removeEventListener('pointerdown', go, true);
    removeEventListener('keydown', go, true);
  };
  addEventListener('pointerdown', go, true);
  addEventListener('keydown', go, true);
}

async function loadBundle(): Promise<{ id: string; title: string; gam: string; files: GameFiles; poster?: Promise<string | undefined> } | undefined> {
  const res = await fetch('./game/manifest.json').catch(() => undefined);
  // A dev server answers a missing file with index.html (status 200): only JSON is a bundle.
  if (!res?.ok || !res.headers.get('content-type')?.includes('json')) return undefined;
  const m: BundleManifest = await res.json();
  const files = new GameFiles();
  await Promise.all(
    m.files.map(async (name) => {
      const r = await fetch(`./game/${name}`);
      if (r.ok) files.set(name, new Uint8Array(await r.arrayBuffer()));
    }),
  );
  return { id: `bundle:${m.id}`, title: m.title, gam: m.gam, files, poster: posterFromFiles(files, m.gam) };
}

/** A project's or bundle's title, loaded only when its play page needs the picture. */
async function posterFromFiles(files: GameFiles, gam: string): Promise<string | undefined> {
  const { titlePoster } = await import('./gfx/titlePoster');
  return titlePoster(files, gam);
}

/** The game's title screen, drawn while the visitor reads its Play button. */
async function posterOf(entry: CatalogEntry): Promise<string | undefined> {
  const { renderTitle } = await import('./gfx/gameShots');
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 200;
  return (await renderTitle(entry, c)) ? c.toDataURL() : undefined;
}

async function choose(): Promise<
  | {
      id: string;
      title: string;
      gam: string;
      files: GameFiles;
      back?: string;
      notice?: string;
      poster?: Promise<string | undefined>;
      /** Its DOS player look (dosPlayer/): a project's companion, an original game's player.json. */
      player?: PlayerPatches;
      /** What its keys do (controls.json), for the touch buttons' names. */
      controls?: unknown;
      /** An imported game's own player About page and first build (dosPlayer/playerOrigin.ts). */
      playerAbout?: PlayerAbout;
    }
  | undefined
> {
  const params = new URLSearchParams(location.search);
  const gameId = params.get('game') ?? pageGame;
  const projectId = params.get('project');
  if (projectId) {
    const p = await loadProject(projectId);
    // the home page's "Continue where you left off" shows the game played last
    if (p) {
      markUsed(projectId);
      // the author's version, lettered on the menu picture when they asked (project/composeFiles.ts)
      const files = p.record.companion?.showVersion ? (await import('./project/composeFiles')).composeFiles(p.files, p.record.companion) : p.files;
      return {
        id: `project:${projectId}`,
        title: p.record.name,
        gam: p.record.gam,
        files,
        poster: posterFromFiles(files, p.record.gam).catch(() => undefined),
        back: './',
        player: companionPatches(p.record.companion, p.record.gam),
        playerAbout: playerAbout(companionOrigin(p.record.companion, p.record.gam)),
      };
    }
  }
  if (gameId) {
    // the short catalog: the play page needs no manuals; a shareware game's notice comes on its own
    const listed = (await loadCatalogList()).find((g) => g.id === gameId && g.gam);
    // (its details hold the controls and player look, and a shareware game's notice)
    const entry = listed ? await withDetails(listed) : listed;
    if (entry) {
      // a Special played here is kept once its window passes (specials/state.ts)
      if (entry.series === 'special') void import('./specials/state').then((m) => m.keepSpecial(entry.id, 'played'));
      // the game starts once its .gam is in; the rest arrive while it plays, as needed (streamGame.ts)
      const streamed = streamHostedGame(entry);
      await streamed.started;
      return {
        id: `game:${entry.id}`,
        title: entry.title,
        gam: entry.gam!,
        files: streamed.files,
        // back to the game's own page in the catalog, with its Look inside, manual and saves
        back: `./#/game/cd:${encodeURIComponent(entry.id)}`,
        poster: posterOf(entry).catch(() => undefined),
        notice: entry.kind === 'shareware' && !isStarterGame(entry) ? entry.notice || 'This game is shareware, copyrighted by its author.' : undefined,
        player: catalogPatches(entry),
        controls: entry.controls,
      };
    }
  }
  return loadBundle();
}

/** Why there is no game to play, with a way back to the games. */
function explain(text: string): void {
  const say = Object.assign(document.createElement('h1'), { textContent: `${text} ` });
  say.style.font = '18px system-ui';
  say.append(Object.assign(document.createElement('a'), { href: './', textContent: 'See all the games →', style: 'color:#ffd400' }));
  // the alert wraps the heading, so it is read out when it replaces "Loading…" and stays the page's h1
  const alert = document.createElement('div');
  alert.setAttribute('role', 'alert');
  alert.append(say);
  root.replaceChildren(alert);
  root.style.padding = '24px';
  root.style.boxSizing = 'border-box';
}

/** A failed network fetch while the browser is offline (its details or catalog were never kept), not some other bug. */
function offlineFetchFailure(e: unknown): boolean {
  // each browser words it differently: "Failed to fetch", "NetworkError when attempting to fetch resource", "Load failed"
  return navigator.onLine === false && e instanceof TypeError && /fetch|network|load failed/i.test(e.message);
}

async function main(): Promise<void> {
  root.textContent = 'Loading…';
  root.style.color = '#ccc';
  root.style.font = '16px system-ui';
  let game: Awaited<ReturnType<typeof choose>>;
  try {
    game = await choose();
  } catch (e) {
    // offline, a game outside the kept tiers: say so, rather than stay on "Loading…"
    if (e instanceof OfflineMissingError) explain(e.message);
    else if (offlineFetchFailure(e)) explain('This game isn’t in your offline copy. Connect to the internet to play it.');
    else throw e;
    return;
  }
  if (!game) {
    const params = new URLSearchParams(location.search);
    const asked = params.get('project')
      ? 'That game isn’t kept in this browser (it may have been deleted, or made in another browser).'
      : params.get('game')
        ? 'That game isn’t in the catalog (the link may be old).'
        : '';
    if (!asked) {
      location.replace('./');
      return;
    }
    // a stale or foreign link says what happened, instead of landing on the home page unexplained
    explain(asked);
    return;
  }
  if (!pageGame) document.title = game.title;
  // the page's heading, for screen readers (the game's screen is the page)
  // (in a header: the player's <main> is replaced as each game starts)
  const heading = document.createElement('header');
  heading.append(Object.assign(document.createElement('h1'), { textContent: game.title }));
  heading.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  document.body.prepend(heading);
  for (const [name, bytes] of Object.entries(await loadSaveData(game.id))) game.files.set(name, bytes);
  if (autoplay) unlockOnFirstTouch();
  let first = true;
  const start = () => {
    // only the first start skips "Play": after the game ends, its start screen comes back
    const autoStart = autoplay && first;
    first = false;
    mountPlayer(root, game.files, game.gam, {
      title: game.title,
      notice: game.notice,
      player: game.player,
      controls: game.controls,
      playerAbout: game.playerAbout,
      poster: game.poster,
      back: game.back ? { href: game.back, label: '← All games' } : undefined,
      ...playSaves(game.id, game.gam),
      saveId: game.id,
      snapshotId: game.id,
      ...playAchievements(game.id, 'web'),
      onQuit: () => !game.back, // stand-alone apps go back to their menu
      onExit: () => {
        if (game.back) location.href = game.back;
        else start();
      },
      autoStart,
    });
  };
  start();
}

void main();

registerServiceWorker();

watchErrors();
watchForUpdates();
