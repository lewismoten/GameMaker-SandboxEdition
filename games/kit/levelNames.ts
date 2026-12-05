// Level names cut at 19 letters: a scene's description (its level name in Play Level, the map markers and "Playing ...") holds 19
// characters, and the serializer drops the rest without a word. Warn-only: it renames nothing. The full title is known only where
// the game's own manual, walkthrough or about text gives a longer one starting with the shown 19 characters.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCENEDESCLEN, parseGame, sceneKind, type Scene } from '@lewismoten/gamemaker-sandbox-engine/formats/game';

/** The most characters a level name shows: the field is SCENEDESCLEN bytes with a closing zero. */
const LEVEL_NAME_SHOWN = SCENEDESCLEN - 1;

export interface CutLevelName {
  file: string;
  scene: number;
  /** What the game shows: all 19 characters the field holds. */
  shown: string;
  /** Longer titles in the game's text that start with `shown` (several when like-named levels share the cut). */
  titles: string[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Longer titles starting with `shown` in the given texts. A name that ends mid-word must continue that word, so a whole 19-letter name followed by more words isn't taken for a cut one. */
function longerTitles(shown: string, texts: string[]): string[] {
  const rest = /[\p{L}\p{N}’']$/u.test(shown) ? "[\\p{L}\\p{N}’'-]" : "[\\p{L}\\p{N}’'(!?]";
  const re = new RegExp(`${escape(shown)}${rest}[^\\n.;:!?"<]*`, 'gu');
  const found = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(re)) found.add(m[0].replace(/[\s,–—-]+$/u, ''));
  return [...found].filter((t) => t.length > LEVEL_NAME_SHOWN).sort();
}

/** Level scenes whose 19-character name is a cut of a longer title in the texts. */
export function cutLevelNames(file: string, scenes: Scene[], texts: string[]): CutLevelName[] {
  const out: CutLevelName[] = [];
  scenes.forEach((s, scene) => {
    if (sceneKind(s) !== 'adventure' || s.desc.length < LEVEL_NAME_SHOWN) return;
    const titles = longerTitles(s.desc, texts);
    if (titles.length) out.push({ file, scene, shown: s.desc, titles });
  });
  return out;
}

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

/** Every cut level name on a built game's disk, against its manual.json, walkthrough.json and about.json. */
export function cutLevelNamesOfGame(id: string, gamesDir: string): CutLevelName[] {
  const dir = join(gamesDir, id);
  const disk = join(dir, 'disk');
  if (!existsSync(disk)) throw new Error('no disk/ (build the game first)');
  const texts = ['manual.json', 'walkthrough.json', 'about.json']
    .map((f) => join(dir, f))
    .filter((f) => existsSync(f))
    .flatMap((f) => strings(JSON.parse(readFileSync(f, 'utf8'))));
  return readdirSync(disk)
    .filter((n) => /\.gam$/i.test(n))
    .sort()
    .flatMap((f) => cutLevelNames(f, parseGame(new Uint8Array(readFileSync(join(disk, f)))).scenes, texts));
}

/** One line per shown name, worded for the author: why it's cut, and when several levels now look the same. */
export function describeCutLevelNames(cuts: CutLevelName[]): string[] {
  const groups = new Map<string, CutLevelName[]>();
  for (const c of cuts) groups.set(`${c.file}\0${c.shown}`, [...(groups.get(`${c.file}\0${c.shown}`) ?? []), c]);
  return [...groups.values()].map((g) => {
    const { file, shown } = g[0];
    const titles = [...new Set(g.flatMap((c) => c.titles))];
    const scenes = g.map((c) => c.scene).join(', ');
    const named = titles.map((t) => `"${t}" is ${t.length} characters`).join(', ');
    const same = g.length > 1 ? ` ${g.length} levels show the same "${shown}".` : '';
    return `${file} scene${g.length > 1 ? 's' : ''} ${scenes}: ${named}; only the first ${LEVEL_NAME_SHOWN} show in menus and maps ("${shown}").${same}`;
  });
}
