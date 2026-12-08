// "What uses this?": which scenes use a file, where a block appears (maps, monsters, the hero,
// other blocks), and which blocks paint with a palette color. Read only: nothing is changed.
import { normalize, type GameFiles } from '../../project/files';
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

function sceneFileName(project: Project, file: string): string {
  return project.files.resolve(file) ?? normalize(file);
}

/** One render's container expansions, shared across scenes and GAMs in the same directory. */
function sceneRootReader(): (project: Project, root: string) => string[] {
  const directories = new WeakMap<GameFiles, { children: Map<string, string[]>; reachable: Map<string, string[]> }>();
  return (project, root) => {
    let cache = directories.get(project.files);
    if (!cache) directories.set(project.files, (cache = { children: new Map(), reachable: new Map() }));
    const childrenOf = (name: string) => {
      let children = cache.children.get(name);
      if (!children) {
        children = [
          ...new Set(
            embeddedFiles(project, name)
              .filter(Boolean)
              .map((child) => sceneFileName(project, child)),
          ),
        ];
        cache.children.set(name, children);
      }
      return children;
    };
    const cached = cache.reachable.get(root);
    if (cached) return cached;
    const seen = new Set([root]);
    const scheduled = new Set([root]);
    const pending = [{ name: root, depth: 0 }];
    // Breadth first visits each file at its shallowest depth. Match ShowGraphic's
    // 64-file path limit; a backdrop's picture is a terminal load, not ShowGraphic.
    for (let i = 0; i < pending.length; i++) {
      const { name, depth } = pending[i];
      const backdrop = name.endsWith('.bkd');
      if (!backdrop && (!name.endsWith('.lst') || depth >= 63)) continue;
      for (const child of childrenOf(name)) {
        if (!child) continue;
        seen.add(child);
        if (!backdrop && !scheduled.has(child)) {
          scheduled.add(child);
          pending.push({ name: child, depth: depth + 1 });
        }
      }
    }
    seen.delete(root);
    const reachable = [...seen];
    cache.reachable.set(root, reachable);
    return reachable;
  };
}

export function sceneReferenceReader(): (project: Project, files: readonly string[]) => SceneReference[] {
  const expand = sceneRootReader();
  return (project, files) =>
    files.flatMap((file, slot) => {
      if (!file) return [];
      const name = sceneFileName(project, file);
      return [{ file: name, slot }, ...expand(project, name).map((child) => ({ file: child, slot, via: name }))];
    });
}

/** Slot counts for the displayed filenames from the project directory. */
export function sceneSlotCounts(project: Project, files: readonly string[]): Map<string, number> {
  const counts = new Map(files.map((file) => [file, 0]));
  if (!counts.size) return counts;

  const slotsByRoot = new Map<string, number>();
  for (const scene of project.game().scenes) {
    for (const file of scene.files) {
      if (!file) continue;
      const root = sceneFileName(project, file);
      slotsByRoot.set(root, (slotsByRoot.get(root) ?? 0) + 1);
    }
  }
  const expand = sceneRootReader();
  const add = (file: string, slots: number) => {
    const count = counts.get(file);
    if (count !== undefined) counts.set(file, count + slots);
  };
  for (const [root, multiplicity] of slotsByRoot) {
    add(root, multiplicity);
    for (const child of expand(project, root)) add(child, multiplicity);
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
  return (file) => (byFile.get(sceneFileName(project, file)) ?? []).map((use) => sceneUse(project, use.scene, use.slot, includeGame, use.via));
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
  if (name.endsWith('.fli')) return withBackdropPictures(project, sceneFiles(project.extras(file, SCENE_SECTION, undefined), project));
  if (name.endsWith('.lst')) return tryParse(() => parseSlideList(bytes).map((entry) => entry.name)) ?? [];
  if (name.endsWith('.bkd')) return tryParse(() => [parseBackdrop(bytes).gif]) ?? [];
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

/** Direct scene slots, embedded file references, Scene Maker sources and explicit editor preview palettes. */
export function fileUses(project: Project, file: string): FileUse[] {
  const n = normalize(file);
  const matches = (name: string) => normalize(name) === n;
  const games = assetGames(project);
  // Embedded owners below already account for these paths; do not add a second scene reference.
  const out: FileUse[] = games.flatMap((game) => game.usesOf(file).map((use) => sceneUse(game, use.scene, use.slot, games.length > 1)));
  for (const [ext, label] of [
    ['lst', 'slide show'],
    ['bkd', 'backdrop'],
    ['snd', 'sound set'],
  ]) {
    if (ext === 'snd' && !n.endsWith('.voc')) continue;
    for (const owner of project.files.byExtension(ext)) {
      const count = embeddedFiles(project, owner).filter(matches).length;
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
      if (project.files.has(owner) && typeof extras.showPalette === 'string' && normalize(extras.showPalette) === n)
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
