// File references in the editor header and the replace and delete confirmations.
import { normalize, type GameFiles } from '../../project/files';
import { h } from '../core/ui';
import { kindOf, KIND_LABELS, type Project } from '../core/project';
import { groupedOrder } from './assetGroups';
import { openInEditor, sceneUses, fileUses, embeddedFiles, partners, type FileUse } from '../core/uses';

/** The line under the file's name: where it is used, each a link, or a tip when nothing uses it. */
export function usedByLine(project: Project, file: string): HTMLElement {
  const uses = fileUses(project, file);
  const line = h('p', { class: 'meta used-by', dataset: { count: String(uses.length) } });
  if (!uses.length) {
    line.append(
      'No known references. Scenes choose their files in the ',
      h('button', { class: 'used-by-link', title: `Open ${project.gam}`, onclick: () => openInEditor(project, project.gam) }, KIND_LABELS.gam),
      '.',
    );
    return line;
  }
  // a palette or sound set can be used by twenty scenes: the first few, and the rest on request,
  // so the line stays one line and the editor below keeps its room
  const link = (u: (typeof uses)[number]) =>
    h(
      'button',
      { class: 'used-by-link', title: `Open ${u.file}`, onclick: () => openInEditor(project, u.file, u.scene === undefined ? {} : { scene: u.scene }) },
      u.text,
    );
  renderLinks(line, 'Used by ', uses, link);
  return line;
}

/** `heading` names a run of links ("character blocks: "); a new run after the first follows a semicolon. */
function renderLinks<T>(line: HTMLElement, prefix: string, uses: readonly T[], link: (use: T) => HTMLElement, heading?: (use: T, previous?: T) => string) {
  const show = (all: boolean) => {
    const shown = all || uses.length <= SHOWN + 1 ? uses : uses.slice(0, SHOWN);
    line.replaceChildren(prefix);
    shown.forEach((u, i) => {
      const head = heading?.(u, shown[i - 1]) ?? '';
      if (i) line.append(head ? '; ' : ', ');
      line.append(head, link(u));
    });
    if (shown.length < uses.length)
      line.append(
        ' and ',
        h(
          'button',
          {
            class: 'used-by-link used-by-more',
            title: 'Show every reference',
            onclick: () => {
              // the first newly shown link (a missing name is plain text, so count links, not items)
              const before = line.querySelectorAll('.used-by-link:not(.used-by-more)').length;
              show(true);
              line.querySelectorAll<HTMLElement>('.used-by-link')[before]?.focus();
            },
          },
          `${uses.length - shown.length} more`,
        ),
      );
    line.append('.');
  };
  show(false);
}

/**
 * "Uses" for a list of files, grouped under what they are ("Uses background blocks: town.bbl; monsters: town.mon."),
 * each a link that opens it (so the breadcrumb and Back work), or nothing when none are named. Names that are not
 * in the project (a renamed or deleted .voc a sound set still names) come first as plain text, so a broken
 * reference shows instead of dropping out of the list.
 */
function usesLine(project: Project, files: readonly string[]): HTMLElement | null {
  const order = groupedOrder();
  const named = [...new Set(files.map(normalize))].filter(Boolean);
  const missing = named.filter((name) => !project.files.has(name)).map((name) => ({ name, missing: true }));
  const rank = (f: string) => order.indexOf(kindOf(f));
  const found = named
    .filter((name) => project.files.has(name))
    .sort((a, b) => rank(a) - rank(b))
    .map((name) => ({ name, missing: false }));
  const all = [...missing, ...found];
  if (!all.length) return null;
  const group = (f: (typeof all)[number]) => (f.missing ? 'missing' : KIND_LABELS[kindOf(f.name)].toLowerCase());
  const line = h('p', { class: 'meta used-by uses', dataset: { count: String(all.length) } });
  renderLinks(
    line,
    'Uses ',
    all,
    (f) =>
      f.missing
        ? h('span', { class: 'uses-missing', title: `${f.name} is not in this project` }, f.name)
        : h('button', { class: 'used-by-link', title: `Open ${f.name}`, onclick: () => openInEditor(project, f.name) }, f.name),
    (f, previous) => (previous !== undefined && group(previous) === group(f) ? '' : `${group(f)}: `),
  );
  return line;
}

/** Embedded files and scene-paired map or animation resources; preview guesses are not dependencies. */
export function fileDependenciesLine(project: Project, file: string): HTMLElement | null {
  const name = normalize(file);
  if (name.endsWith('.chr'))
    return usesLine(
      project,
      partners(project, file, 5, 6).map((p) => p.file),
    );
  if (name.endsWith('.mon'))
    return usesLine(
      project,
      partners(project, file, 3, 4).map((p) => p.file),
    );
  if (!name.endsWith('.map')) return usesLine(project, embeddedFiles(project, file));
  const scenes = project.game().scenes;
  const files = sceneUses(project, file).flatMap((u) => (scenes[u.scene!]?.files ?? []).filter((f) => /\.(bbl|mon)$/i.test(f)));
  return usesLine(project, files);
}

/** How many uses the line names before "and N more". */
const SHOWN = 3;

/** Keep each file or scene once, even when several slots reference the same asset. */
function directOwners(uses: FileUse[]): Set<string> {
  const owners = new Set<string>();
  for (const use of uses) {
    if (use.reference) continue;
    const file = normalize(use.file);
    owners.add(use.scene === undefined ? file : `${file}:${use.scene}`);
  }
  return owners;
}

/** Follow containers to their scene owners, stopping at files already visited in slide-show loops. */
function ownerPlaces(project: Project, owners: Set<string>): Set<string> {
  const places = new Set<string>();
  const visited = new Set<string>();
  const pending = [...owners];
  while (pending.length) {
    const owner = pending.pop()!;
    if (visited.has(owner)) continue;
    visited.add(owner);
    const containerOwners = /\.(lst|bkd|snd|fli)$/.test(owner) ? directOwners(fileUses(project, owner)) : new Set<string>();
    // Count each scene once across direct uses and containers, retaining unplaced file owners.
    if (containerOwners.size) pending.push(...containerOwners);
    else places.add(owner);
  }
  return places;
}

function sharedNote(project: Project, uses: FileUse[], change: string): string {
  const owners = directOwners(uses);
  const count = ownerPlaces(project, owners).size;
  if (count < 2) return '';
  if (owners.size > 1) return ` It is shared: ${change} in all ${count} places.`;
  const [owner] = owners;
  return ` ${owner} is used in ${count} places.`;
}

/** Show the same references as the editor, then describe sharing using the full list. */
function ownerList(project: Project, file: string, change: string): string {
  const uses = fileUses(project, file);
  if (!uses.length) return '';
  const shown = uses
    .slice(0, 6)
    .map((use) => use.text)
    .join('; ');
  const more = uses.length > 6 ? ` and ${uses.length - 6} more` : '';
  return `${shown}${more}.${sharedNote(project, uses, change)}`;
}

export function replaceMessage(project: Project, file: string, source: string): string {
  const list = ownerList(project, file, 'it changes');
  return `Replace ${file.toUpperCase()} with the copied ${source.toUpperCase()}? Its current contents and editor extras will be replaced.${list ? ` Used by: ${list}` : ''}`;
}

/** Files a sidebar import would overwrite that something still uses, one line each with its references; none when none. */
export function importReplaceLines(project: Project, incoming: GameFiles): string[] {
  const lines: string[] = [];
  for (const [name, bytes] of incoming.entries()) {
    const current = project.files.get(name);
    if (!current || sameBytes(current, bytes)) continue;
    const list = ownerList(project, name, 'it changes');
    if (list) lines.push(`${name.toUpperCase()} is used by: ${list}`);
  }
  return lines;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function deleteMessage(project: Project, file: string): string {
  // PLAYGAME reads <game>.HIS for its Top Ten and starts an empty one without it (code/GM/HISCOREL.C:40)
  const stem = normalize(file).replace(/\.his$/, '');
  if (stem !== normalize(file) && project.files.byExtension('gam').some((gam) => normalize(gam).replace(/\.[^.]*$/, '') === stem)) {
    return `Delete ${file}? It holds this game's high scores; without it, the game starts an empty Top Ten.`;
  }
  const list = ownerList(project, file, 'it goes missing');
  return list ? `Delete ${file}? It is still used by: ${list}` : `Delete ${file}? No known references.`;
}

/** A use's text, capped so six of them still fit a phone-sized confirm dialog. */
function brief(text: string): string {
  return text.length > USE_TEXT_MAX ? `${text.slice(0, USE_TEXT_MAX - 1).trimEnd()}…` : text;
}

const USE_TEXT_MAX = 40;

/**
 * Rename rewrites only this game's scene slots; anything else that names the file (a sound set, slide show,
 * backdrop, Scene Maker source, another game, a saved preview palette) keeps the old name. Empty when nothing would.
 */
export function renameMessage(project: Project, file: string, name: string): string {
  const gam = normalize(project.gam);
  const uses = fileUses(project, file);
  const left = uses.filter((use) => use.scene === undefined || normalize(use.file) !== gam);
  if (!left.length) return '';
  const shown = left
    .slice(0, 6)
    .map((use) => brief(use.text))
    .join('; ');
  const more = left.length > 6 ? ` and ${left.length - 6} more` : '';
  // only claim the scenes follow the rename when one of this game's scenes names the file
  const scenes = uses.some((use) => use.scene !== undefined && normalize(use.file) === gam);
  const lead = scenes ? "This game's scenes will use the new name, but these still name" : 'These still name';
  return `Rename ${file} to ${name}? ${lead} ${file} and will not find it: ${shown}${more}.`;
}
