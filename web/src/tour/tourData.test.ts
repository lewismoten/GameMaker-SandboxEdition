// The tour's data: every step well formed, short enough for a phone's bubble, pointing at
// controls the page's code really makes, and only Sandbox games' sprites, sounds and music
// (never a secret game's, never the Bard of Bizarre's recordings).
import { ASSET_GROUPS } from '../editor/shell/assetGroups';
import { CAST } from '../cast/castData';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHAPTERS } from './chapters/index';
import { tourLines } from './lines';
import { BARKS, HOSTS, MAX_CAPTION, MAX_SAY, MUSIC, PROPS, SOUNDS, captionOf, cssList, type Opener } from './steps';
import { CHAPTER_PAGES } from './tourPages';

const GAMES = join(__dirname, '../../../games');
const about = (id: string) => JSON.parse(readFileSync(join(GAMES, id, 'about.json'), 'utf8')) as { title: string; secret?: boolean; series?: string };
const gameIds = readdirSync(GAMES).filter((d) => existsSync(join(GAMES, d, 'about.json')));
const secret = gameIds.filter((id) => about(id).secret);

/** Where each page's controls are made: a selector's classes and ids must appear in these. */
const SOURCES: Record<string, string[]> = {
  home: ['main.ts', 'imported/ratingStars.ts', 'settingsMenu.ts', 'theme.ts', 'viewSwitch.ts', 'tour/tourButton.ts', 'walkthrough/button.ts', 'editor/shell'],
  library: ['library'],
  achievements: ['achievements'],
  cast: ['cast'],
  guide: ['manual/webManual.ts', 'manual/guideSections.ts', 'manual/printables/viewer.ts'],
  credits: ['main.ts', 'settingsMenu.ts', 'theme.ts', 'tour/tourButton.ts', 'credits', 'pageToc.ts'],
  editor: ['main.ts', 'editor', 'assistant/chat/panel.ts', 'walkthrough/player.ts'],
  desk: [
    'desk',
    'desk/pc',
    'desk/disks',
    'desk/boxes',
    'desk/room',
    'desk/props',
    'manual/magazine/viewer.ts',
    'manual/printables/items.ts',
    'manual/printables/viewer.ts',
    'retro/bbs/lineSpeedControls.ts',
    'retro/gmReg',
    'viewSwitch.ts',
    'tour/tourButton.ts',
  ],
  dos: ['dosPage', 'retro/gmReg', 'viewSwitch.ts', 'tour/tourButton.ts'],
};
/** Include nested modules after controls are split out; never use test assertions as evidence. */
const sourceFiles = (full: string): string[] =>
  statSync(full).isDirectory()
    ? readdirSync(full).flatMap((name) => sourceFiles(join(full, name)))
    : full.endsWith('.ts') && !full.endsWith('.test.ts')
      ? [full]
      : [];
const sourceText = (paths: string[]) =>
  [...new Set(paths.flatMap((p) => sourceFiles(join(__dirname, '..', p))))].map((f) => readFileSync(f, 'utf8')).join('\n');

const sourceTexts = new Map<string, string>();
/** A page's source text, read once however many chapters are on that page. */
const pageText = (page: string) => {
  if (!sourceTexts.has(page)) {
    let text = sourceText(SOURCES[page] ?? []);
    // castPage renders each article's id from the member's id.
    if (page === 'cast' && text.includes('id: `cast-${m.id}`')) text += '\n' + CAST.map((m) => `cast-${m.id}`).join('\n');
    sourceTexts.set(page, text);
  }
  return sourceTexts.get(page)!;
};

/** Whether a page's source has this text, looked for once per page. */
const found = new Map<string, boolean>();
const pageHas = (page: string, needle: string) => {
  const key = `${page}\0${needle}`;
  if (!found.has(key)) found.set(key, pageText(page).includes(needle));
  return found.get(key)!;
};

const steps = CHAPTERS.flatMap((c) => c.steps.map((s) => ({ c, s })));

describe('the tour’s data', () => {
  beforeAll(() => {
    for (const c of CHAPTERS) pageText(c.page);
  });

  it('names both header controls that can bring a player back to Games', () => {
    const cue = steps.find(({ s }) => s.id === 'home-games')?.s.say;
    expect(cue).toMatch(/\bGames\b/);
    expect(cue).toMatch(/\blogo\b/i);
  });

  it('has a page list in step with its chapters', () => {
    expect([...new Set(CHAPTERS.map((c) => c.page))].sort()).toEqual([...CHAPTER_PAGES].sort());
  });

  it('gives every step a stable, unique, lowercase id', () => {
    const ids = steps.map(({ s }) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { c, s } of steps) {
      expect(s.id).toMatch(/^[a-z0-9-]+$/);
      expect(s.id.startsWith(`${c.id}-`)).toBe(true);
    }
    for (const c of CHAPTERS) expect(c.id).toMatch(/^[a-z0-9-]+$/);
  });

  it('names every Overview group when the tour lists its headings', () => {
    const line = steps.find(({ s }) => s.id === 'edit-around-groups')?.s.say;
    for (const group of ASSET_GROUPS) expect(line).toContain(group.title);
  });

  it('keeps bubbles and captions short', () => {
    for (const { c, s } of steps) {
      expect(s.say.length, s.id).toBeLessThanOrEqual(MAX_SAY);
      expect(captionOf(c, s).length, s.id).toBeLessThanOrEqual(MAX_CAPTION);
      expect(s.say.trim(), s.id).toBe(s.say);
    }
  });

  it('points only at steps that need a target, and moves only to ones it has', () => {
    for (const { s } of steps) {
      if (s.action === 'point' || s.action === 'press') expect(s.target, s.id).toBeDefined();
      if (s.click || s.opens) expect(s.action, s.id).toBe('press');
    }
  });

  it('points at controls the page’s code makes', () => {
    for (const c of CHAPTERS) {
      const opener = (o?: Opener) => (o ? [o.by, o.shown, o.close] : []);
      const css = c.steps
        .flatMap((s) => [...(s.target ? [...cssList(s.target.css), ...cssList(s.target.reveal), ...opener(s.target.in)] : []), ...opener(s.opens)])
        .concat(c.ready);
      for (const sel of css) {
        for (const [, name] of sel.matchAll(/[.#]([a-z][\w-]*)/gi)) expect(pageHas(c.page, name), `${c.id}: ${sel} (${name})`).toBe(true);
        for (const [, href] of sel.matchAll(/href="([^"]+)"/g)) expect(pageHas(c.page, `'${href}'`), `${c.id}: ${sel}`).toBe(true);
      }
      for (const s of c.steps) if (s.target?.text) expect(pageHas(c.page, s.target.text), `${s.id}: ${s.target.text}`).toBe(true);
    }
  });

  it('has every bark clip, each a small file', () => {
    for (const name of Object.values(BARKS).flat()) {
      const file = join(__dirname, '../../public/tour/sfx', `${name}.ogg`);
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeLessThan(4096);
    }
  });

  it('uses only Sandbox games’ sprites, sounds and music', () => {
    const games = [
      ...Object.values(HOSTS).map((x) => x.game),
      ...Object.values(PROPS).map((x) => x.game),
      ...Object.values(SOUNDS).map((x) => x.split('/')[0]),
      ...Object.values(MUSIC).map((x) => x.split('/')[0]),
    ];
    for (const g of new Set(games)) {
      expect(gameIds, g).toContain(g);
      expect(about(g).secret, g).toBeFalsy();
      expect(about(g).series, g).not.toBe('bizarre');
    }
    // and each file is really on that game's disk
    for (const f of [...Object.values(SOUNDS).map((x) => `${x}.voc`), ...Object.values(MUSIC)]) {
      const [g, name] = f.split('/');
      expect(existsSync(join(GAMES, g, 'disk', name)), f).toBe(true);
    }
  });

  it('never names a secret game', () => {
    const all = JSON.stringify(CHAPTERS).toLowerCase();
    for (const id of secret) {
      expect(all).not.toContain(about(id).title.toLowerCase());
      expect(all).not.toMatch(new RegExp(`\\b${id}\\b`));
    }
  });

  it('lists every line for the voice clips', () => {
    const lines = tourLines();
    // all but Teddy's barks
    expect(lines.length).toBe(steps.filter(({ c, s }) => (s.speaker ?? c.speaker) !== 'teddy').length);
    expect(lines.map((l) => l.speaker)).not.toContain('Teddy');
    for (const l of lines) {
      expect(l.where).toMatch(/^\w[\w ]*: /);
      expect(l.text.length).toBeGreaterThan(0);
    }
  });
});
