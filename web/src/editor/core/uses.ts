// "What uses this?": which scenes use a file, where a block appears (maps, monsters, the hero,
// other blocks), and which blocks paint with a palette color. Read only: nothing is changed.
import { normalize, referenceName, type GameFiles } from '../../project/files';
import { fromCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { parseBlocks, BLOCK_COUNTS, BLOCK_SIZE, MONBL, type BlockKind } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { parseMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { parseMonsters } from '@lewismoten/gamemaker-sandbox-engine/formats/monster';
import { parseCharacter, frameCount } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { ADVTYPE, ADV_FILES, START_FILES, END_FILES } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { parseBackdrop, parseSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { parseSoundSet } from '@lewismoten/gamemaker-sandbox-engine/formats/sound';
import { SCENE_SECTION, sceneFiles } from '../editors/animation/scene/sceneModel';
import { assetGames } from '../shell/gameProject';
import type { Project } from './project';
import { formatHash } from '../../urlState';

/** Opens another of the project's files in the workspace (as following a link to it would). */
export function openInEditor(project: Project, file: string, params: Record<string, number | string> = {}): void {
  location.hash = formatHash(['p', project.id, file], params);
}

interface Use {
  /** The file it is found in (open it to see). */
  file: string;
  /** What it is, in a few words: "level 3 · map: 42 cells". */
  text: string;
  count: number;
  /** For a use in a scene: the scene's number, so the link opens the integrator on that scene. */
  scene?: number;
}

export interface FileUse extends Use {
  /** Omitted for a direct reference. Both kinds below still belong in the editor's reference list. */
  reference?: 'indirect' | 'preview';
}

/** A scene's name as the integrator shows it. */
export function sceneName(project: Project, i: number): string {
  const s = project.game().scenes[i];
  return fromCp437(s?.desc ?? '').trim() || (i === 0 ? 'Start scene' : i === 1 ? 'End scene' : `Scene ${i}`);
}

/** The slot's name ("Map", "Title song"…) for a scene of its kind. */
function slotName(project: Project, scene: number, slot: number): string {
  const s = project.game().scenes[scene];
  const names: readonly string[] = s?.gametype === ADVTYPE ? ADV_FILES : scene === 0 ? START_FILES : END_FILES;
  return names[slot] ?? `File ${slot + 1}`;
}

interface SceneReference {
  file: string;
  slot: number;
  via?: string;
}

function graphicLoader(raw: string) {
  const ext = raw.slice(-4).toLowerCase();
  return ext === '.lst' || ext === '.bkd' ? ext : '';
}

function graphicChildren(bytes: Uint8Array | undefined, loader: '.lst' | '.bkd'): string[] {
  if (!bytes) return [];
  return tryParse(() => (loader === '.lst' ? parseSlideList(bytes).map((entry) => entry.name) : [parseBackdrop(bytes).gif])) ?? [];
}

interface SceneExpansion {
  root: string;
  indirect: string[];
}

interface SceneGraphic {
  file: string;
  loader: ReturnType<typeof graphicLoader>;
  children?: SceneGraphic[];
  expansion?: SceneExpansion;
}

/** One render's container expansions, shared across scenes and GAMs in the same directory. */
function sceneRootReader() {
  const directories = new WeakMap<GameFiles, Map<string, SceneGraphic>>();
  return (project: Project, raw: string) => {
    let cache = directories.get(project.files);
    if (!cache) directories.set(project.files, (cache = new Map()));
    // ShowGraphic selects its loader from the reference before DOS filename truncation.
    const graphic = (reference: string): SceneGraphic => ({ file: referenceName(project.files, reference), loader: graphicLoader(reference) });
    const cached = (entry: SceneGraphic) => {
      const key = entry.loader + ':' + entry.file;
      const existing = cache.get(key);
      if (existing) return existing;
      cache.set(key, entry);
      return entry;
    };
    const root = cached(graphic(raw));
    if (root.expansion) return root.expansion;
    const children = (entry: SceneGraphic) => {
      if (!entry.loader) return [];
      return (entry.children ??= [...new Set(graphicChildren(project.files.get(entry.file), entry.loader))].map(graphic));
    };
    // A converging list may first be reached through the file it later opens as a backdrop.
    // Check for another bounded list path that avoids that file, without enumerating paths.
    const independentBackdrops = new Map<string, boolean>();
    const reachesBackdrop = (target: SceneGraphic) => {
      if (root.file === target.file) return false;
      const known = independentBackdrops.get(target.file);
      if (known !== undefined) return known;
      independentBackdrops.set(target.file, false);
      const visited = new Set([root]);
      const queue = [{ entry: root, depth: 0 }];
      for (let i = 0; i < queue.length; i++) {
        const { entry, depth } = queue[i];
        if (entry.loader !== '.lst' || depth >= 63) continue;
        for (const child of children(entry)) {
          if (child.file === target.file) {
            if (child.loader === '.bkd') {
              independentBackdrops.set(target.file, true);
              return true;
            }
            continue;
          }
          if (!child.file || child.loader !== '.lst') continue;
          const next = cached(child);
          if (visited.has(next)) continue;
          visited.add(next);
          queue.push({ entry: next, depth: depth + 1 });
        }
      }
      return false;
    };
    const seen = new Set<string>();
    const scheduled = new Set([root]);
    const pending = [{ entry: root, active: [root.file], depth: 0 }];
    // Breadth first visits each file and loader at their shallowest depth. Match ShowGraphic's
    // 64-file path limit; a backdrop's picture is a terminal load, not ShowGraphic.
    for (let i = 0; i < pending.length; i++) {
      const { entry, active, depth } = pending[i];
      if (!entry.loader || (entry.loader === '.lst' && depth >= 63)) continue;
      for (const child of children(entry)) {
        if (!child.file) continue;
        // ShowGraphic rejects an active resolved filename before choosing either loader.
        // A backdrop's picture is loaded directly, so it does not use this path guard.
        if (entry.loader === '.lst' && active.includes(child.file) && (child.loader !== '.bkd' || !reachesBackdrop(child))) continue;
        seen.add(child.file);
        if (entry.loader === '.lst' && child.loader) {
          const next = cached(child);
          if (scheduled.has(next)) continue;
          scheduled.add(next);
          pending.push({ entry: next, active: [...active, next.file], depth: depth + 1 });
        }
      }
    }
    seen.delete(root.file);
    root.expansion = { root: root.file, indirect: [...seen] };
    return root.expansion;
  };
}

export function sceneReferenceReader(): (project: Project, files: readonly string[]) => SceneReference[] {
  const expand = sceneRootReader();
  return (project, files) =>
    files.flatMap((file, slot) => {
      if (!file) return [];
      const { root, indirect } = expand(project, file);
      return [{ file: root, slot }, ...indirect.map((child) => ({ file: child, slot, via: root }))];
    });
}

/** Slot counts for the displayed filenames from the project directory. */
export function sceneSlotCounts(project: Project, files: readonly string[]): Map<string, number> {
  const counts = new Map(files.map((file) => [file, 0]));
  if (!counts.size) return counts;

  const expand = sceneRootReader();
  const slotsByRoot = new Map<SceneExpansion, number>();
  for (const scene of project.game().scenes) {
    for (const file of scene.files) {
      if (!file) continue;
      const root = expand(project, file);
      slotsByRoot.set(root, (slotsByRoot.get(root) ?? 0) + 1);
    }
  }
  const add = (file: string, slots: number) => {
    const count = counts.get(file);
    if (count !== undefined) counts.set(file, count + slots);
  };
  for (const [{ root, indirect }, multiplicity] of slotsByRoot) {
    add(root, multiplicity);
    for (const file of indirect) add(file, multiplicity);
  }
  return counts;
}

/** Index the individual scene slots for callers that display their descriptions. */
export function sceneUsageIndex(project: Project, includeGame = false): (file: string) => FileUse[] {
  const references = sceneReferenceReader();
  const byFile = new Map<string, { scene: number; slot: number; via?: string }[]>();
  project.game().scenes.forEach((scene, i) => {
    for (const { file, slot, via } of references(project, scene.files)) {
      let uses = byFile.get(file);
      if (!uses) byFile.set(file, (uses = []));
      uses.push({ scene: i, slot, via });
    }
  });
  return (file) => (byFile.get(referenceName(project.files, file)) ?? []).map((use) => sceneUse(project, use.scene, use.slot, includeGame, use.via));
}

/** Every scene slot that reaches the file, with indirect uses attributed to their list/backdrop. */
export function sceneUses(project: Project, file: string, includeGame = false): FileUse[] {
  return sceneUsageIndex(project, includeGame)(file);
}

function sceneUse(project: Project, scene: number, slot: number, includeGame: boolean, via?: string): FileUse {
  const prefix = includeGame ? `${project.gam} · ` : '';
  return {
    file: project.gam,
    text: `${prefix}${sceneName(project, scene)} · ${slotName(project, scene, slot).toLowerCase()}${via ? ` via ${via}` : ''}`,
    count: 1,
    scene,
    ...(via ? { reference: 'indirect' } : {}),
  };
}

function withBackdropPictures(project: Project, sources: string[]): string[] {
  return sources.flatMap((source) => (normalize(source).endsWith('.bkd') ? [source, ...embeddedFiles(project, source)] : [source]));
}

/** File names stored inside a slide show, backdrop or sound set, in playback order, or kept in an animation's Scene Maker scene. */
export function embeddedFiles(project: Project, file: string): string[] {
  const bytes = project.files.get(file);
  if (!bytes) return [];
  const name = normalize(file);
  // A raw reference can select a different loader than the stored DOS name. Keep the
  // stored interpretation as a fallback for callers inspecting an unplaced container.
  const loader = graphicLoader(file) || graphicLoader(name);
  if (loader) return graphicChildren(bytes, loader);
  if (name.endsWith('.fli')) return withBackdropPictures(project, sceneFiles(project.extras(file, SCENE_SECTION, undefined), project));
  if (name.endsWith('.snd'))
    return (
      tryParse(() =>
        parseSoundSet(bytes)
          .digital.filter((name) => name && name[0] !== ' ')
          .map((name) => `${name}.voc`),
      ) ?? []
    );
  return [];
}

/** Immediate owners, including raw loader spellings reached from scenes or unplaced lists. */
function graphicOwners(project: Project, games: Project[]) {
  const owners = new Map<string, { file: string; loader: '.lst' | '.bkd'; children: string[] }>();
  const add = (raw: string) => {
    const loader = graphicLoader(raw);
    if (!loader) return;
    const file = project.files.resolve(raw);
    if (!file) return;
    const key = loader + ':' + file;
    if (!owners.has(key)) owners.set(key, { file, loader, children: graphicChildren(project.files.get(file), loader) });
  };
  for (const ext of ['lst', 'bkd']) for (const file of project.files.byExtension(ext)) add(file);
  for (const game of games) for (const scene of game.game().scenes) for (const raw of scene.files) add(raw);
  // Map iteration visits newly discovered interpretations too. Retain duplicate child
  // names for occurrence counts; expand each owner/loader only once, even in cycles.
  for (const owner of owners.values()) if (owner.loader === '.lst') for (const raw of owner.children) add(raw);
  return [...owners.values()];
}

/** Direct scene slots, embedded file references, Scene Maker sources and explicit editor preview palettes. */
export function fileUses(project: Project, file: string): FileUse[] {
  const n = referenceName(project.files, file);
  const matches = (name: string) => referenceName(project.files, name) === n;
  const games = assetGames(project);
  // Embedded owners below already account for these paths; do not add a second scene reference.
  const out: FileUse[] = games.flatMap((game) => game.usesOf(file).map((use) => sceneUse(game, use.scene, use.slot, games.length > 1)));
  const graphics = graphicOwners(project, games);
  for (const [ext, label] of [
    ['lst', 'slide show'],
    ['bkd', 'backdrop'],
    ['snd', 'sound set'],
  ]) {
    if (ext === 'snd' && !n.endsWith('.voc')) continue;
    const owners =
      ext === 'snd'
        ? project.files.byExtension(ext).map((file) => ({ file, children: embeddedFiles(project, file) }))
        : graphics.filter((owner) => owner.loader === `.${ext}`);
    for (const { file: owner, children } of owners) {
      const count = children.filter(matches).length;
      if (count) out.push({ file: owner, text: `${label} ${owner}`, count });
    }
  }
  // an animation's editable scene is editor-only (the companion), but rebuilding the .fli needs its files
  for (const [owner, extras] of Object.entries(project.companion?.files ?? {})) {
    if (!normalize(owner).endsWith('.fli') || extras[SCENE_SECTION] === undefined || !project.files.has(owner)) continue;
    const sources = sceneFiles(extras[SCENE_SECTION], project);
    const count = withBackdropPictures(project, sources).filter(matches).length;
    if (count) {
      const use: FileUse = { file: owner, text: `${owner} Scene Maker source`, count };
      if (!sources.some(matches)) use.reference = 'indirect';
      out.push(use);
    }
  }
  if (n.endsWith('.pal'))
    for (const [owner, extras] of Object.entries(project.companion?.files ?? {}))
      if (project.files.has(owner) && typeof extras.showPalette === 'string' && matches(extras.showPalette))
        out.push({ file: owner, text: `${owner} editor preview`, count: 1, reference: 'preview' });
  return out;
}

/** The level scenes that use `file` in `slot`, with the file each has in `other`. */
export function partners(project: Project, file: string, slot: number, other: number): { scene: number; file: string }[] {
  const n = normalize(file);
  const out: { scene: number; file: string }[] = [];
  const seen = new Set<string>();
  project.game().scenes.forEach((s, i) => {
    const f = s.files[other] && normalize(s.files[other]);
    if (s.gametype === ADVTYPE && normalize(s.files[slot] ?? '') === n && f && !seen.has(f) && project.files.has(f)) {
      seen.add(f);
      out.push({ scene: i, file: f });
    }
  });
  return out;
}

/** A monster's animation blocks, up to the end marker (100 or more). */
const picsOf = (pic: [number, number][]) => {
  const end = pic.findIndex(([b]) => b >= MONBL);
  return (end < 0 ? pic : pic.slice(0, end)).map(([b]) => b);
};

function tryParse<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

/** Where block `index` of a block set is used: the maps, monsters or heroes of the scenes that use the set, and its own set's chains. */
export function blockUses(project: Project, file: string, index: number): Use[] {
  const kind = file.split('.').pop()!.toLowerCase() as BlockKind;
  const out: Use[] = [];
  const get = (f: string) => project.files.get(f)!;
  if (kind === 'bbl') {
    for (const p of partners(project, file, 2, 1)) {
      const m = tryParse(() => parseMap(get(p.file)));
      const count = m ? m.blocks.reduce((n, b) => n + (b === index ? 1 : 0), 0) : 0;
      if (count) out.push({ file: p.file, text: `${p.file} (${sceneName(project, p.scene)}): ${count} cell${count === 1 ? '' : 's'}`, count });
    }
    const raw = get(file);
    const blocks = parseBlocks(raw, Math.max(BLOCK_COUNTS.bbl, Math.ceil(raw.length / BLOCK_SIZE)));
    blocks.forEach((b, i) => {
      if (i === index) return;
      const how = [b.nextBl === index && 'changes into it', b.touchBl === index && 'becomes it when touched'].filter(Boolean).join(', ');
      if (how) out.push({ file, text: `Block ${i} ${how}`, count: 1 });
    });
    for (const p of partners(project, file, 2, 5)) {
      const c = tryParse(() => parseCharacter(get(p.file)));
      const inv = c ? [...c.inv].filter((v) => v === index).length : 0;
      if (inv) out.push({ file: p.file, text: `${p.file}: in the starting inventory`, count: inv });
    }
  } else if (kind === 'mbl') {
    for (const p of partners(project, file, 4, 3)) {
      const mons = tryParse(() => parseMonsters(get(p.file))) ?? [];
      const which = mons.flatMap((m, i) => (m.used && picsOf(m.pic).includes(index) ? [i] : []));
      if (which.length) out.push({ file: p.file, text: `${p.file}: monster${which.length === 1 ? '' : 's'} ${which.join(', ')}`, count: which.length });
    }
  } else if (kind === 'cbl') {
    for (const p of partners(project, file, 6, 5)) {
      const c = tryParse(() => parseCharacter(get(p.file)));
      let count = 0;
      c?.sequences.forEach((s) =>
        s.frames.slice(0, frameCount(s)).forEach((f) => {
          if (f.pic2 === MONBL) return; // fires a monster
          count += (f.pic1 === index ? 1 : 0) + (f.pic2 === index ? 1 : 0);
        }),
      );
      if (count) out.push({ file: p.file, text: `${p.file}: ${count} frame part${count === 1 ? '' : 's'}`, count });
    }
  }
  return out;
}

/** The block sets shown with a palette: those of the scenes that use it, else every set it is the fallback for. */
function blockSetsFor(project: Project, pal: string): string[] {
  const n = normalize(pal);
  const sets = new Set<string>();
  for (const s of project.game().scenes)
    if (s.gametype === ADVTYPE && normalize(s.files[0] ?? '') === n)
      for (const slot of [2, 4, 6]) s.files[slot] && project.files.has(normalize(s.files[slot])) && sets.add(normalize(s.files[slot]));
  if (!sets.size)
    for (const k of ['bbl', 'mbl', 'cbl'] as const) for (const f of project.files.byExtension(k)) if (project.paletteFor(f).source === n) sets.add(f);
  return [...sets];
}

/** Which blocks paint with `color`, set by set, among those shown with the palette. */
export function colorUses(project: Project, pal: string, color: number): Use[] {
  const out: Use[] = [];
  for (const f of blockSetsFor(project, pal)) {
    const kind = f.split('.').pop() as BlockKind;
    const raw = project.files.get(f)!;
    const blocks = parseBlocks(raw, Math.max(BLOCK_COUNTS[kind], Math.ceil(raw.length / BLOCK_SIZE)));
    const which = blocks.flatMap((b, i) => (b.pixels.includes(color) ? [i] : []));
    if (which.length) out.push({ file: f, text: `${f}: block${which.length === 1 ? '' : 's'} ${listRuns(which)}`, count: which.length });
  }
  return out;
}

/** 1, 2, 3, 7, 9, 10 → "1–3, 7, 9–10". */
export function listRuns(ns: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < ns.length;) {
    let j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
    parts.push(j > i ? `${ns[i]}–${ns[j]}` : String(ns[i]));
    i = j + 1;
  }
  return parts.join(', ');
}
