// The Library's walkthroughs: one card per listed game whose catalog entry names a walkthrough
// (games/<id>/walkthrough.json), with how long it plays (its timeline's frames at its fps), and
// a picture of the game's title screen. Opening one plays it in the site's walkthrough player.
import type { CatalogEntry } from '../project/files';
import type { Sheet } from '../manual/printables/kit';
import type { ShelfItem } from './shelf';

/** The game's title screen, as a picture the size of a VGA screen. */
async function titleSheet(entry: CatalogEntry): Promise<Sheet | undefined> {
  const [{ renderTitle }, { sheet }, { h }] = await Promise.all([import('../gfx/gameShots'), import('../manual/printables/kit'), import('../editor/core/ui')]);
  const canvas = h('canvas', { width: 320, height: 200, style: 'display:block;width:100%;height:100%;image-rendering:pixelated' });
  if (!(await renderTitle(entry, canvas).catch(() => false))) return undefined;
  return sheet(4, 2.5, 'walk-thumb', canvas);
}

/** The listed games' walkthroughs (shelfGames chose them: a secret one only once revealed), and their pictures by key. */
export function walkShelf(games: readonly CatalogEntry[]): { items: ShelfItem[]; thumbs: [string, () => Promise<Sheet | undefined>][] } {
  const withWalk = games.filter((g) => g.walkthrough && g.gam);
  const items: ShelfItem[] = withWalk.map((g) => ({
    key: `${g.id}:walkthrough`,
    title: 'Walkthrough',
    note: 'The whole game played start to finish',
    icon: '🎬',
    type: 'walkthrough',
    owner: g.id,
    ownerTitle: g.title,
    open: { via: 'walk', game: g.id },
    seconds: g.walkthroughSeconds,
  }));
  return { items, thumbs: withWalk.map((g) => [`${g.id}:walkthrough`, () => titleSheet(g)]) };
}
