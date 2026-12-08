// What the Library shows, read from the catalog: each boxed game's manual and the paper in its
// box (manual/printables/items.ts), the Bard of Bizarre's games' maps, the Game-Maker box's
// Owner's Guide and paper (gmItems.ts), and the site's own reading (siteShelf.ts). Each piece
// keeps the way to draw its first sheet, for the card's thumbnail (thumbs.ts). Each game's
// walkthrough is listed too (walkShelf.ts), its walkthrough video and the videos about the site
// (videos.ts). A secret game is on it only once revealed in this browser: the catalog
// (loadCatalog) lists it then.
import type { CatalogEntry } from '../project/files';
import { isSandboxGame, loadCatalog } from '../project/files';
import { setAuthorMarks } from './tinyShelf';
import { isOldSecret } from '../project/secretGames';
import type { BoxItem } from '../manual/printables/viewer';
import type { PrintContext, Sheet } from '../manual/printables/kit';
import { GM_OWNER, SITE_OWNER, shelfGames, typeOfPiece, type ShelfItem } from './shelf';
import { siteShelf } from './siteShelf';
import { mergeShared } from './shared';
import { walkShelf } from './walkShelf';
import { cdPrintItems, gamePrintItems } from './printShelf';
import { gameVideoShelf, videoShelf } from './videos';
import { scoopIssue } from '../manual/printables/scoopIssue';
import { gmCoverSheet, hintCoverSheet, magazineCoverSheet, manualCoverSheet } from './covers';

export interface Shelf {
  items: ShelfItem[];
  /** Draws a piece's first sheet, by ShelfItem.key (the manuals and the site's pages have none: a cover or an icon instead). */
  thumbs: Map<string, () => Promise<Sheet | undefined>>;
  /** The listed games, by id, for opening their boxes. */
  games: Map<string, CatalogEntry>;
}

/** The pieces a game without a box has (gameManual.ts openGameMaps). */
const MAP_PIECES = new Set(['worldmap', 'levelmaps']);

/** Whether the desk's toy whistle has been picked up (its zine found). */
async function zineFound(): Promise<boolean> {
  try {
    const { loadAchievements } = await import('../achievements/store');
    return Object.hasOwn((await loadAchievements()).unlocked, 'desk-zine');
  } catch {
    return false;
  }
}

export async function loadShelf(): Promise<Shelf> {
  const [entries, zine, { boxItems }, { gmBoxItems }, { shotCache }, { levelMaps }] = await Promise.all([
    loadCatalog().catch(() => [] as CatalogEntry[]),
    zineFound(),
    import('../manual/printables/items'),
    import('../manual/printables/gmItems'),
    import('../manual/printables/kit'),
    import('../manual/printables/levelMaps'),
  ]);
  // the catalog lists a secret game only once it is revealed in this browser (secretGames.ts)
  const unlocked = new Set(entries.filter((e) => isOldSecret(e.id)).map((e) => e.id));
  const { boxed, maps } = shelfGames(entries, unlocked);
  // the walkthroughs' lengths load while the boxes are listed
  const walks = walkShelf([...boxed, ...maps]);
  // and the games' walkthrough videos: the shelved games' in their order, then any other listed game's
  const shelved = new Set([...boxed, ...maps]);
  setAuthorMarks([...shelved]);
  const videos = gameVideoShelf([...shelved, ...entries.filter((e) => !shelved.has(e) && (!isOldSecret(e.id) || unlocked.has(e.id)))]);
  // the boxes' family, as the boxes themselves count it (gameManual.ts, dosManual.ts), so the Scoop's numbers match
  const family = entries.filter(isSandboxGame);
  const items: ShelfItem[] = [];
  const thumbs = new Map<string, () => Promise<Sheet | undefined>>();
  const games = new Map<string, CatalogEntry>();
  const add = (owner: string, ownerTitle: string, piece: BoxItem, open: ShelfItem['open'], ctx?: PrintContext) => {
    const own = ctx?.printables.items;
    const key = `${owner}:${piece.id}`;
    const ownItem = /^own\d+$/.test(piece.id) ? own?.[Number(piece.id.slice(3))] : undefined;
    // a box's newsletter, numbered as it prints its own number and date (gen.ts newsletter)
    const no = piece.id === 'newsletter' && ctx ? scoopIssue(ctx.entry.id, family) : undefined;
    const issue = no ? { no } : undefined;
    items.push({ key, title: piece.title, note: piece.note, icon: piece.icon, type: typeOfPiece(owner, piece.id, ownItem), owner, ownerTitle, open, issue });
    // the Level Maps: the first level's picture, as the printed maps crop it (its pages are mostly key and captions)
    const levels = piece.id === 'levelmaps' && ctx ? levelMaps(ctx) : undefined;
    // a hint book: just its cover, not every page of questions laid out first
    const book = ownItem?.kind === 'hintbook' && ctx ? ownItem : undefined;
    thumbs.set(key, levels ? () => levels.preview() : book ? () => hintCoverSheet(ctx!, book) : async () => (await piece.render())[0]);
  };

  for (const entry of boxed) {
    const manual = entry.original!.manual!;
    const ctx: PrintContext = { entry, family, printables: entry.original?.printables ?? {}, manual, shot: shotCache(entry) };
    games.set(entry.id, entry);
    items.push({
      key: `${entry.id}:manual`,
      // a manual named just for its game says what it is
      title: manual.title && manual.title !== entry.title ? manual.title : `${entry.title} manual`,
      note: 'The printed manual, stapled',
      icon: '📖',
      type: 'manual',
      owner: entry.id,
      ownerTitle: entry.title,
      open: { via: 'box', game: entry.id, start: 'manual' },
    });
    thumbs.set(`${entry.id}:manual`, () => manualCoverSheet(entry));
    for (const piece of boxItems(ctx)) add(entry.id, entry.title, piece, { via: 'box', game: entry.id, start: piece.id }, ctx);
  }
  for (const entry of maps) {
    const ctx: PrintContext = { entry, family: [], printables: entry.original?.printables ?? {}, manual: { title: '', pages: [] }, shot: shotCache(entry) };
    games.set(entry.id, entry);
    for (const piece of boxItems(ctx).filter((i) => MAP_PIECES.has(i.id)))
      add(entry.id, entry.title, piece, { via: 'box', game: entry.id, start: piece.id, maps: true }, ctx);
  }

  // the print shop: each game's disk labels and box, and the two CDs (printables/printShop.ts, loaded when drawn)
  const shop = () => import('../manual/printables/printShop');
  for (const entry of [...boxed, ...maps])
    for (const it of gamePrintItems(entry)) {
      items.push(it);
      if (it.open.via === 'print') {
        const start = it.open.start;
        thumbs.set(it.key, async () => (await shop()).printThumb(start, entry));
      }
    }

  const gmTitle = 'The Game-Maker box';
  items.push({
    key: `${GM_OWNER}:manual`,
    title: 'Game-Maker 3.0 Owner’s Guide',
    note: 'The manual, comb-bound',
    icon: '📘',
    type: 'manual',
    owner: GM_OWNER,
    ownerTitle: gmTitle,
    open: { via: 'gm', start: 'manual' },
  });
  thumbs.set(`${GM_OWNER}:manual`, () => gmCoverSheet(entries.find((e) => e.id === 'teddy')));
  for (const piece of gmBoxItems(family)) add(GM_OWNER, gmTitle, piece, { via: 'gm', start: piece.id });
  // the Game-Maker box flat and the CD labels: the Game-Maker box's and its CD's after the Game-Maker box's paper, TURBO BUTTON's after the magazine
  const [gmBox, gmCd, turboCd] = cdPrintItems(gmTitle);
  for (const it of [gmBox, gmCd, turboCd])
    if (it.open.via === 'print') {
      const start = it.open.start;
      thumbs.set(it.key, async () => (await shop()).printThumb(start));
    }
  items.push(gmBox, gmCd);

  const walked = await walks;
  items.push(...walked.items);
  for (const [key, make] of walked.thumbs) thumbs.set(key, make);
  items.push(...(await videos));
  const site = siteShelf(zine);
  items.push(site[0], site[1], turboCd, ...site.slice(2), ...videoShelf());
  thumbs.set(`${SITE_OWNER}:magazine`, () => magazineCoverSheet(entries));
  thumbs.set(`${SITE_OWNER}:magazine-1993`, () => magazineCoverSheet(entries, 1));
  if (zine) thumbs.set(`${SITE_OWNER}:zine`, async () => (await import('../manual/zine/zineItem')).zineCover());
  return { items: mergeShared(items), thumbs, games };
}
