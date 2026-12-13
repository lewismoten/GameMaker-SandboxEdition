// Opening a game that was saved with "Export as one web page" (or an exported web app's
// index.html): the page carries every game file in its <script id="gm-game">, so it can
// come back as an ordinary Game-Maker project.
import { decodeGame, readSinglePageAsync } from '../export/singlePage';
import { GameFiles } from './files';

interface PageGame {
  title: string;
  gam: string;
  files: GameFiles;
}

/** The game inside an exported page's HTML, or undefined if the page has none. */
export async function gameFromPageHtml(html: string, signal?: AbortSignal): Promise<PageGame | undefined> {
  const game = await readSinglePageAsync(html, signal);
  if (!game) return undefined;
  const files = new GameFiles(await decodeGame(game, game.external, { signal }));
  const gam = files.mainGame(game.gam) ?? game.gam;
  return { title: game.title, gam, files };
}

/** The first picked/dropped .html file that holds a game. */
export async function gameFromPageFiles(list: File[], signal?: AbortSignal): Promise<PageGame | undefined> {
  for (const f of list) {
    if (!/\.html?$/i.test(f.name)) continue;
    signal?.throwIfAborted();
    const html = await f.text();
    const found = await gameFromPageHtml(html, signal);
    if (found) return found;
  }
  return undefined;
}
