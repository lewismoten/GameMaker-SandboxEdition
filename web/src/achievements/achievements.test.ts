// The achievements' bookkeeping: unlocks happen once and keep their first date, progress
// unlocks at the end and never goes back, the record survives a fresh read, derived totals
// come from the catalog, and nothing in the catalog gives away a game kept out of sight.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const saves: Record<string, Record<string, Uint8Array>> = {};
const writes: { id: string; quiet?: boolean }[] = [];
vi.mock('./highScores', () => ({ allMineTables: async () => ({}) }));
vi.mock('../project/storage', () => ({
  loadSaveData: async (id: string) => ({ ...(saves[id] ?? {}) }),
  writeSaveFile: async (id: string, name: string, bytes: Uint8Array, o: { quiet?: boolean } = {}) => {
    writes.push({ id, quiet: o.quiet });
    (saves[id] ??= {})[name] = bytes;
  },
}));

import { ACHIEVEMENTS, CATEGORIES, DESK_PROPS, LIBRARY_KINDS, MAG_FEATURES, WORLD_MAP_STYLES, achievementById, progressOf, shownText } from './catalog';
import { GAME_SPOTS, gameSpot } from './index';
import { SHELF_TYPES } from '../library/shelf';
import { SECTIONS } from '../manual/magazine/issue';
import { themeOf } from '../manual/printables/worldMapThemes';
import { parseGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import {
  FILE,
  SAVE_ID,
  achievementsWritten,
  countOccurrence,
  forgetForTests,
  loadAchievements,
  mergeRecords,
  parseRecord,
  progress,
  resetAchievements,
  tally,
  unlockAchievement,
} from './store';
import { goalProgress, goalTargets, refreshGoals } from './goals';
import { repeatProgress } from './repeatGoals';
import { levelStanding } from './levels';

const stored = () => parseRecord(saves[SAVE_ID]?.[FILE]);

beforeEach(() => {
  for (const k of Object.keys(saves)) delete saves[k];
  writes.length = 0;
  forgetForTests();
});

describe('achievements store', () => {
  it('keeps independent repeated events across merges, with a bounded count', async () => {
    await loadAchievements();
    await countOccurrence('win:test', 3);
    await achievementsWritten();
    const earlier = parseRecord(saves[SAVE_ID][FILE]);
    const separate = parseRecord(undefined);
    separate.sets['win:test'] = ['an-independent-win'];
    await countOccurrence('win:test', 3);
    await countOccurrence('win:test', 3);
    await achievementsWritten();
    const count = writes.length;
    await countOccurrence('win:test', 3);
    await achievementsWritten();
    expect(writes).toHaveLength(count);
    expect(stored().sets['win:test']).toHaveLength(3);
    expect(mergeRecords(earlier, stored()).sets['win:test']).toHaveLength(3);
    expect(mergeRecords(separate, stored()).sets['win:test']).toHaveLength(4);
  });

  it('unlocks once, keeps the first date and writes quietly', async () => {
    unlockAchievement('play-first');
    await loadAchievements();
    await achievementsWritten();
    const first = stored().unlocked['play-first'];
    expect(first).toBeTypeOf('number');
    const n = writes.length;
    unlockAchievement('play-first');
    unlockAchievement('play-first');
    await achievementsWritten();
    expect(writes.length).toBe(n);
    expect(stored().unlocked['play-first']).toBe(first);
    expect(writes.every((w) => w.id === SAVE_ID && w.quiet)).toBe(true);
  });

  it.each([false, true])('preserves saved epoch dates through unlock guards (loaded first: %s)', async (loaded) => {
    const unlocked = { 'play-first': 0, 'heart-all': 0, 'export-all': 0 };
    saves[SAVE_ID] = { [FILE]: new TextEncoder().encode(JSON.stringify({ unlocked, progress: { 'heart-all': { n: 24, of: 24 } } })) };
    if (loaded) await loadAchievements();
    unlockAchievement('play-first');
    progress('heart-all', 24, 24);
    for (const platform of ['web', 'dos', 'windows', 'mac', 'linux']) tally('export-all', platform);
    await loadAchievements();
    await achievementsWritten();
    forgetForTests();
    const record = await loadAchievements();
    expect(record.unlocked).toEqual(unlocked);
    expect(Object.hasOwn(record.unlocked, 'desk-gm')).toBe(false);
  });

  it('ignores unknown ids', async () => {
    unlockAchievement('no-such-thing');
    await loadAchievements();
    await achievementsWritten();
    expect(Object.keys(stored().unlocked)).toEqual([]);
  });

  it('survives a fresh read', async () => {
    unlockAchievement('desk-power');
    await loadAchievements();
    await achievementsWritten();
    forgetForTests();
    const r = await loadAchievements();
    expect(r.unlocked['desk-power']).toBeTypeOf('number');
  });

  it('unlocks progress at the end, and progress never goes back', async () => {
    await loadAchievements();
    progress('heart-all', 3, 24);
    expect((await loadAchievements()).unlocked['heart-all']).toBeUndefined();
    progress('heart-all', 2, 24);
    expect((await loadAchievements()).progress['heart-all']).toEqual({ n: 3, of: 24 });
    progress('heart-all', 24, 24);
    await achievementsWritten();
    expect(stored().unlocked['heart-all']).toBeTypeOf('number');
  });

  it('tallies items toward a fixed total, once each, only the ones that count', async () => {
    await loadAchievements();
    for (const k of ['web', 'web', 'files', 'dos', 'windows', 'mac']) tally('export-all', k);
    let r = await loadAchievements();
    expect(r.progress['export-all']).toEqual({ n: 4, of: 5 });
    expect(r.unlocked['export-all']).toBeUndefined();
    tally('export-all', 'linux');
    r = await loadAchievements();
    expect(r.unlocked['export-all']).toBeTypeOf('number');
  });

  it('keeps no item a fixed list doesn’t count', async () => {
    await loadAchievements();
    tally('mag-features', 'cover');
    tally('mag-features', 'gripes');
    const r = await loadAchievements();
    expect(r.sets['mag-features']).toEqual(['gripes']);
    expect(r.progress['mag-features']).toEqual({ n: 1, of: MAG_FEATURES.length });
  });

  it('merges another tab’s record: earliest dates, furthest progress, every item', () => {
    const a = { unlocked: { x: 5 }, progress: { p: { n: 2, of: 5 } }, sets: { s: ['a'] } };
    const b = { unlocked: { x: 3, y: 9 }, progress: { p: { n: 4, of: 5 } }, sets: { s: ['b', 'a'] } };
    expect(mergeRecords(a, b)).toEqual({ unlocked: { x: 3, y: 9 }, progress: { p: { n: 4, of: 5 } }, sets: { s: ['a', 'b'] } });
  });

  it('reads a broken file as empty', () => {
    expect(parseRecord(new TextEncoder().encode('{nope'))).toEqual({ unlocked: {}, progress: {}, sets: {} });
  });

  it('resets', async () => {
    unlockAchievement('cast-visit');
    await loadAchievements();
    await resetAchievements();
    expect(stored().unlocked).toEqual({});
  });
});

describe('achievements catalog', () => {
  it('has unique ids, a known category and text for each', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const cats = new Set(CATEGORIES.map((c) => c.id));
    for (const a of ACHIEVEMENTS) {
      expect(cats.has(a.category)).toBe(true);
      expect(a.title && a.desc && a.icon).toBeTruthy();
      if (a.hidden) expect(a.hint).toBeTruthy();
      if (a.items) expect(a.items.length).toBe(a.of);
    }
  });

  it('recognizes epoch unlocks in hidden progress and level standings while absent badges stay unearned', () => {
    const hidden = { ...achievementById('desk-clock')!, of: 3 };
    const first = achievementById('every-win-1')!;
    const next = achievementById('every-win-3')!;
    const record = { unlocked: { [hidden.id]: 0, [first.id]: 0 }, progress: { [hidden.id]: { n: 1, of: 3 } }, sets: {} };
    expect(progressOf(hidden, record)).toEqual({ n: 3, of: 3 });
    expect(progressOf(hidden, { ...record, unlocked: {} })).toBeUndefined();
    expect(levelStanding(first, ACHIEVEMENTS, record.unlocked)).toEqual({ current: 1, next });
    expect(levelStanding(first, ACHIEVEMENTS, {})).toEqual({ current: 0, next: first });
    // Inherited properties cannot earn badges either.
    expect(progressOf(hidden, { ...record, unlocked: Object.create(record.unlocked) })).toBeUndefined();
  });

  it('lists the desk props as hidden finds', () => {
    for (const id of DESK_PROPS) expect(achievementById(id)?.hidden).toBe(true);
  });

  it('hides a hidden one’s text until it is unlocked', () => {
    const egg = achievementById('egg-all')!;
    expect(shownText(egg, false).title).toBe('???');
    expect(shownText(egg, false).desc).not.toContain(egg.desc);
    expect(shownText(egg, true).title).toBe(egg.title);
  });

  it('keeps the breed and adventure count out of the locked egg-teddy hint', () => {
    const { desc } = shownText(achievementById('egg-teddy')!, false);
    expect(desc).not.toMatch(/\bcorgis?\b/i);
    expect(desc).not.toMatch(/\b(?:three|3)\b/i);
  });

  it('names no game kept out of sight', () => {
    // every games/<id> whose about.json says "secret": true: neither its id nor its title may appear
    const root = join(__dirname, '../../../games');
    const words: string[] = [];
    for (const id of existsSync(root) ? readdirSync(root) : []) {
      const about = join(root, id, 'about.json');
      if (!existsSync(about)) continue;
      const a = JSON.parse(readFileSync(about, 'utf8'));
      if (a.secret) words.push(id, ...(a.title ? [a.title] : []));
    }
    const text = JSON.stringify(ACHIEVEMENTS).toLowerCase() + readFileSync(join(__dirname, 'catalog.ts'), 'utf8').toLowerCase();
    for (const w of words) expect(text).not.toContain(w.toLowerCase());
  });
});

describe('where they fire', () => {
  // every id the site fires by name: unlockAchievement('x'), progress('x', …), tally('x', …),
  // a prop's achieve('x') or pressable(…, { id: 'x' }), and a gm-achievement event's detail
  const src = join(__dirname, '..');
  const fired = new Set<string>();
  const walk = (dir: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, f.name);
      // the guided tour fires none (its desk-… are step ids)
      if (f.isDirectory()) {
        if (p !== join(src, 'tour')) walk(p);
      } else if (/\.ts$/.test(f.name) && !/\.test\.ts$/.test(f.name)) {
        const text = readFileSync(p, 'utf8');
        const res = [
          /\b(?:unlockAchievement|achieve|progress|tally)\('([\w-]+)'/g,
          /\{ id: '([\w-]+)'(?:, title|\s*\})/g,
          /detail: \{ id: '([\w-]+)'(?:, item: \w+)? \}/g,
          /^\s*\w+: '(desk-[\w-]+)',$/gm, // DESK_PROGRAMS
        ];
        for (const re of res) for (const m of text.matchAll(re)) fired.add(m[1]);
      }
    }
  };
  walk(src);

  it('fires only ids the catalog has', () => {
    const unknown = [...fired].filter(
      (id) => /^(desk|bbs|tty|check|make|watch|print|play|link|library|mag|zine|sofa|offline)-/.test(id) && !achievementById(id),
    );
    expect(unknown).toEqual([]);
  });

  it('fires every achievement somewhere', () => {
    // the ones fired from a computed id or a count: the Download chooser's export-<kind>, the
    // derived totals, and the tin hearts and felt eggs counted in start.ts
    const counted = (id: string) => /^export-/.test(id) || !!achievementById(id)?.from || /^(heart|egg|honor)-/.test(id) || GAME_SPOTS.some((s) => s.id === id);
    const never = ACHIEVEMENTS.filter((a) => !fired.has(a.id) && !counted(a.id)).map((a) => a.id);
    expect(never).toEqual([]);
  });
});

describe('derived totals', () => {
  const catalog = [
    { id: 'a', original: {}, company: 'Sandbox Software', walkthrough: 'w/a.json' },
    { id: 'b', original: {} },
    { id: 'c', original: {}, series: 'bizarre', company: 'The Bard of Bizarre', walkthrough: 'w/c.json' },
    { id: 'd' },
  ] as never[];

  it('counts Sandbox, Bizarre and walkthrough games from the catalog', () => {
    expect(goalTargets(catalog, 'sandbox')).toEqual(['a', 'b']);
    expect(goalTargets(catalog, 'bizarre')).toEqual(['c']);
    expect(goalTargets(catalog, 'walkthroughs')).toEqual(['a', 'c']);
  });

  it('counts the Starters apart from the Sandbox games, played and finished', () => {
    const list = [
      ...catalog,
      { id: 's1', original: {}, company: 'Sandbox Software', series: 'starter' },
      { id: 's2', original: {}, series: 'starter' },
    ] as never[];
    expect(goalTargets(list, 'starters')).toEqual(['s1', 's2']);
    expect(goalTargets(list, 'startersDone')).toEqual(['s1', 's2']);
    expect(goalTargets(list, 'sandbox')).toEqual(['a', 'b']);
  });

  it('counts every listed Teddy game, so a new one in the catalog raises the total', () => {
    const teddies = [
      { id: 'teddy', original: {}, company: 'Sandbox Software' },
      { id: 'teddy2', original: {}, company: 'Sandbox Software' },
      { id: 'teddyfan', original: {}, company: 'Sandbox Software' },
      { id: 'teddy4' },
    ] as never[];
    expect(goalTargets(teddies, 'teddy')).toEqual(['teddy', 'teddy2']);
    expect(goalTargets([...teddies, { id: 'teddy3', original: {}, company: 'Sandbox Software' }] as never[], 'teddy')).toEqual(['teddy', 'teddy2', 'teddy3']);
    expect(goalProgress(goalTargets(teddies, 'teddy'), ['teddy'])).toEqual({ n: 1, of: 2 });
  });

  it('counts finished Sandbox and Bizarre games from the same lists as played ones', () => {
    expect(goalTargets(catalog, 'sandboxDone')).toEqual(goalTargets(catalog, 'sandbox'));
    expect(goalTargets(catalog, 'bizarreDone')).toEqual(goalTargets(catalog, 'bizarre'));
  });

  it('counts only listed games as done (one played but not listed adds nothing)', () => {
    expect(goalProgress(goalTargets(catalog, 'sandbox'), ['a', 'zz', 'd'])).toEqual({ n: 1, of: 2 });
  });
});

describe('repeat-play goals', () => {
  const listed = [
    { id: 'a', gam: 'a.gam' },
    { id: 'b', gam: 'b.gam' },
    { id: 'art', gam: null },
  ] as never[];

  it('requires the tier in each playable listed game, without counting other games', async () => {
    await loadAchievements();
    await countOccurrence('won:a', 10);
    await countOccurrence('won:a', 10);
    await countOccurrence('won:a', 10);
    await countOccurrence('won:b', 10);
    await countOccurrence('won:unlisted', 10);
    await refreshGoals(listed);
    await achievementsWritten();
    expect(goalTargets(listed, 'everyWin')).toEqual(['a', 'b']);
    expect(stored().unlocked['every-win-1']).toBeTypeOf('number');
    expect(stored().progress['every-win-3']).toEqual({ n: 1, of: 2 });
    expect(stored().unlocked['every-win-3']).toBeUndefined();
    expect(stored().progress['every-life-1']).toEqual({ n: 0, of: 2 });
    expect(repeatProgress(['a', 'b'], { 'life:a': ['same', 'same', 'other'] }, 'life', 3)).toEqual({ n: 0, of: 2 });
  });
});

describe('lists kept in step with what they count', () => {
  const games = join(__dirname, '../../../games');
  const about = (id: string) => JSON.parse(readFileSync(join(games, id, 'about.json'), 'utf8')) as { title: string; blurb?: string; secret?: boolean };

  it('counts every kind of paper on the Library’s shelves', () => {
    expect([...LIBRARY_KINDS]).toEqual(SHELF_TYPES.map(([t]) => t));
  });

  it('counts TURBO BUTTON features the issue runs', () => {
    const ids = new Set(SECTIONS.map((s) => s.id));
    for (const f of MAG_FEATURES) expect(ids.has(f)).toBe(true);
  });

  it('counts World Map styles that a game shown to everyone is drawn in', () => {
    const shown = readdirSync(games)
      .filter((id) => existsSync(join(games, id, 'about.json')) && !about(id).secret)
      .map((id) => themeOf({ id, ...about(id) }).id);
    expect(new Set(shown)).toEqual(new Set(WORLD_MAP_STYLES));
  });

  it('finds each game spot’s scenes in its built game', () => {
    for (const spot of GAME_SPOTS) {
      const gam = readdirSync(join(games, spot.game, 'disk')).find((f) => /\.gam$/i.test(f))!;
      const game = parseGame(new Uint8Array(readFileSync(join(games, spot.game, 'disk', gam))));
      const hits = game.scenes.filter((sc) => spot.scene.test(sc.desc.trim()));
      expect(hits.length, spot.id).toBeGreaterThan(0);
      const a = achievementById(spot.id)!;
      // a counted spot: its scenes and its ending make up the whole total
      if (a.of) expect(hits.length + (spot.won ? 1 : 0)).toBe(a.of);
    }
  });

  it('counts a game spot’s scenes and ending, in that game only', async () => {
    await loadAchievements();
    gameSpot('game:brief', 'Chapter 2 Done');
    gameSpot('game:snowbound', 'Chapter 1 Done');
    gameSpot('brief', undefined, true);
    gameSpot('blaster', '3a The Big Name');
    const r = await loadAchievements();
    expect(r.sets['brief-chapters']).toEqual(['2', '4']);
    expect(r.unlocked['blaster-big-name']).toBeTypeOf('number');
  });
});
