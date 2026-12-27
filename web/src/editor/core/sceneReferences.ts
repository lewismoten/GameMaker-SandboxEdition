// Resolve scene file slots and follow the slide shows and backdrops they load.
import { parseBackdrop, parseSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { referenceName, type GameFiles } from '../../project/files';
import type { Project } from './project';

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
  try {
    return loader === '.lst' ? parseSlideList(bytes).map((entry) => entry.name) : [parseBackdrop(bytes).gif];
  } catch {
    return [];
  }
}

export function embeddedGraphicFiles(file: string, storedName: string, bytes: Uint8Array): string[] | undefined {
  // A raw reference can select a different loader than the stored DOS name. Use the
  // stored interpretation as a fallback when inspecting an unplaced container.
  const loader = graphicLoader(file) || graphicLoader(storedName);
  return loader ? graphicChildren(bytes, loader) : undefined;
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

/** Immediate owners, including raw loader spellings reached from scenes or unplaced lists. */
export function graphicOwners(project: Project, games: Project[]) {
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
