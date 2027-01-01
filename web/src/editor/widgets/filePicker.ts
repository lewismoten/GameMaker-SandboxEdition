// Choosing a file visually instead of from a drop-down: a dialog of thumbnails of this
// game's files, the CD library or public original games, plus search and ways to make or
// add one from your computer. Library files are copied into the game when chosen.
import './filePicker.css';
import { companionPatches } from '../../dosPlayer/playerRecord';
import { h, clear, modal, pickFiles, toast } from '../core/ui';
import { KIND_LABELS, Project, kindOf, type FileKind } from '../core/project';
import { fileThumb, KIND_ICON } from './thumbs';
import { libraryFile, libraryGame, libraryItems, libraryThumbSource, type LibraryItem, type LibrarySource } from '../core/library';
import { templateFor } from '../shell/templates';
import { GameFiles, normalize } from '../../project/files';
import { previewButton, stopPreview } from './preview';
import { parseBackdrop } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { decodeVoc, isVoc } from '@lewismoten/gamemaker-sandbox-engine/formats/voc';
import { classifySound, SOUND_GROUPS, type SoundGroup } from '../../audio/soundProfile';
import { paintIndexed } from '../core/draw';
import { importedNameNote } from './limitNote';
import { sceneSlotCounts } from '../core/sceneReferences';

interface PickOptions {
  title?: string;
  current?: string;
  /** Offer "None" (an empty slot). */
  allowNone?: boolean;
  /** What "None" means here, e.g. "Scene palette". */
  noneLabel?: [string, string];
  /** Extra kinds that also fit (graphic slots take gif/fli/bkd/txt/lst). */
  kinds?: FileKind[];
  /** Adding a file: start on the library and leave out this game's own files. */
  adding?: boolean;
  /** More ways to make a file (convert an image, record a sound...); each resolves with the new file's name. */
  actions?: { label: string; run: () => Promise<string | undefined> }[];
}

/** Independent formats whose thumbnails need no neighboring files. */
const ALONE = new Set<FileKind>(['voc', 'cmf', 'snd', 'fli', 'gif', 'pal']);

/** The sound group of a .VOC (remembered: library sounds are measured once). */
const groups = new Map<string, SoundGroup | undefined>();
function vocGroup(key: string, bytes: Uint8Array | undefined): SoundGroup | undefined {
  if (!groups.has(key) || key.startsWith('mine:')) {
    let g: SoundGroup | undefined;
    try {
      if (bytes && isVoc(bytes)) {
        const v = decodeVoc(bytes);
        g = v.samples.length ? classifySound(v.samples, v.sampleRate) : undefined;
      }
    } catch {
      g = undefined;
    }
    groups.set(key, g);
  }
  return groups.get(key);
}

/** Resolves with the chosen file name, '' for none, or undefined if canceled. */
export function pickFile(project: Project, kind: FileKind, opts: PickOptions = {}): Promise<string | undefined> {
  const kinds = opts.kinds ?? [kind];
  const grouped = kinds.length === 1 && kind === 'voc';
  return modal<string>(opts.title ?? `Choose ${KIND_LABELS[kind].toLowerCase()}`, (close0) => {
    const close = (v: string | undefined) => {
      stopPreview();
      close0(v);
    };
    const grid = h('div', { class: 'pick-grid', dataset: { listArea: '' } });
    const filters = h('div', { class: 'pick-filters', role: 'group', 'aria-label': 'Sound groups' });
    const tabs = h('div', { class: 'pick-tabs', role: 'tablist', 'aria-label': 'Where to pick from' });
    let filter: SoundGroup | 'all' = 'all';
    let io: IntersectionObserver | undefined;
    let shown = 0; // which listing is current, so a slow library load doesn't land on another tab
    let query = '';
    let sourceGame = '';
    const gameFilter = h('select', {
      'aria-label': 'Filter by source game',
      hidden: '',
      onchange: () => {
        sourceGame = gameFilter.value;
        layout(listed, emptyMessage);
      },
    });
    type Cell = { el: HTMLElement; group?: SoundGroup; none?: boolean; game?: string };
    let listed: Cell[] = [];
    let emptyMessage: HTMLElement | null = null;
    const search = h('input', {
      type: 'search',
      placeholder: 'File name or source game',
      'aria-label': 'Search files and source games',
      oninput: (event: Event) => {
        query = (event.target as HTMLInputElement).value.trim().toLocaleLowerCase();
        layout(listed, emptyMessage);
      },
    });

    const card = (label: string, thumb: HTMLElement, meta: string, onPick: () => void, selected = false, preview?: HTMLElement | null) => {
      const cell = h(
        'div',
        { class: 'pick-cell', dataset: { search: `${label} ${meta}` } },
        h(
          'button',
          { class: `pick-card ${selected ? 'selected' : ''}`, onclick: onPick, title: label },
          thumb,
          h('strong', null, label),
          h('small', null, meta),
        ),
        preview ?? null,
      );
      return cell;
    };
    const thumbCanvas = (cell: HTMLElement) => () => cell.querySelector<HTMLCanvasElement>('canvas.thumb');

    /** Sound-group chips filter cards while preserving their source priority. */
    const layout = (cells: Cell[], empty: HTMLElement | null) => {
      listed = cells;
      emptyMessage = empty;
      const visible = cells.filter(
        (cell) =>
          (!sourceGame || cell.game === sourceGame || cell.none) &&
          (cell.none || !query || (cell.el.dataset.search ?? cell.el.textContent)?.toLocaleLowerCase().includes(query)),
      );
      const message = query ? h('p', { class: 'hint' }, 'No matching files. Try another file name or game title.') : empty;
      if (!grouped) {
        clear(grid, ...visible.map((c) => c.el), visible.length ? null : message);
        return;
      }
      const count = (g: SoundGroup) => visible.filter((c) => c.group === g).length;
      const chip = (id: SoundGroup | 'all', text: string, n: number, hint = '') =>
        h(
          'button',
          {
            type: 'button',
            class: 'pick-chip',
            'aria-pressed': String(filter === id),
            title: hint,
            onclick: () => {
              filter = id;
              layout(cells, empty);
            },
          },
          text,
          h('small', null, String(n)),
        );
      clear(
        filters,
        chip('all', 'All', visible.filter((c) => !c.none).length),
        ...SOUND_GROUPS.filter((g) => count(g.id)).map((g) => chip(g.id, `${g.icon} ${g.label}`, count(g.id), `Sounds like: ${g.hint}`)),
      );
      const matching = filter === 'all' ? visible : visible.filter((cell) => cell.group === filter);
      const group = SOUND_GROUPS.find((item) => item.id === filter);
      const parts: (HTMLElement | null)[] =
        group && matching.length
          ? [h('h3', { class: 'pick-group' }, `${group.icon} ${group.label}`, h('small', null, ` · ${group.hint}`)), ...matching.map((cell) => cell.el)]
          : matching.map((cell) => cell.el);
      clear(
        grid,
        ...parts,
        parts.length ? null : filter === 'all' ? message : h('p', { class: 'hint' }, 'No matching files in this sound group. Choose All or another group.'),
      );
    };

    const showMine = () => {
      shown++;
      search.disabled = false;
      io?.disconnect();
      const names = kinds.flatMap((k) => project.files.byExtension(k));
      // Scene slots that show the file, directly or through a slide show or backdrop (as Quick open and the cards count).
      const uses = sceneSlotCounts(project, names);
      const none = opts.allowNone
        ? card(
            opts.noneLabel?.[0] ?? 'None',
            h('span', { class: 'thumb icon' }, '∅'),
            opts.noneLabel?.[1] ?? 'leave the slot empty',
            () => close(''),
            opts.current === '',
          )
        : null;
      const cells = names.map((n) => {
        const bytes = project.files.get(n);
        const el = card(
          n.toUpperCase(),
          fileThumb(n, bytes, {
            files: project.files,
            gam: project.gam,
            palette: project.shownPalette(n),
            patches: companionPatches(project.companion, project.gam),
          }),
          `${(bytes?.length ?? 0).toLocaleString()} bytes · used ${uses.get(n) ?? 0}×`,
          () => close(n),
          normalize(opts.current ?? '') === n,
        );
        el.append(
          previewButton(
            n,
            async () => project.files.get(n),
            thumbCanvas(el),
            async () => ({
              files: project.files,
              gam: project.gam,
              palette: project.shownPalette(n),
              patches: companionPatches(project.companion, project.gam),
            }),
            () => el.querySelector<HTMLElement>('.pick-card small'),
          ) ?? '',
        );
        return { el, group: grouped ? vocGroup(`mine:${n}`, bytes) : undefined };
      });
      const empty = h(
        'p',
        { class: 'hint' },
        `This game has no ${KIND_LABELS[kind].toLowerCase()} yet. Make a new one, add one from your computer, or take one from the library.`,
      );
      layout(none ? [{ el: none, none: true }, ...cells] : cells, empty);
    };

    const showLibrary = async (source: LibrarySource = 'cd') => {
      const me = ++shown;
      search.disabled = true;
      listed = [];
      io?.disconnect();
      clear(filters);
      clear(grid, h('p', { class: 'hint' }, source === 'originals' ? 'Loading Sandbox & Bizarre assets…' : 'Loading the CD library…'));
      const items = (await Promise.all(kinds.map((k) => libraryItems(k, source, false)))).flat();
      if (me !== shown) return;
      search.disabled = false;
      // Draw each thumbnail when it scrolls into view: library games load on demand.
      io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io!.unobserve(e.target);
          const item = (e.target as HTMLElement & { item?: LibraryItem }).item!;
          const k = kindOf(item.name);
          const paletteData = k === 'pal' && item.game.fileFacts?.[item.name]?.paletteData;
          if (paletteData) {
            try {
              const palette = Uint8Array.from(atob(paletteData), (byte) => byte.charCodeAt(0));
              if (palette.length === 768) {
                e.target.querySelector('.thumb')?.replaceWith(fileThumb(item.name, palette, { files: new GameFiles() }));
                continue;
              }
            } catch {
              /* Older or damaged metadata falls back to its source archive. */
            }
          }
          const src = ALONE.has(k) ? Promise.resolve({ files: new GameFiles() }) : libraryThumbSource(item);
          void Promise.all([libraryFile(item), src])
            .then(([bytes, s]) => {
              const current = e.target.querySelector('.thumb');
              if (k === 'cbl' && current instanceof HTMLCanvasElement && e.target.querySelector('.pick-play.playing')) return;
              current?.replaceWith(fileThumb(item.name, bytes, s));
            })
            .catch(() => undefined);
        }
      });
      const cells = items.map((item) => {
        const el = card(
          item.name.toUpperCase(),
          h('span', { class: 'thumb icon' }, KIND_ICON[kindOf(item.name)]),
          `${item.game.title} · ${item.size.toLocaleString()} bytes`,
          () => void take(item),
        ) as HTMLElement & {
          item?: LibraryItem;
        };
        el.item = item;
        el.append(
          previewButton(
            item.name,
            () => libraryFile(item),
            thumbCanvas(el),
            () => libraryThumbSource(item),
            () => el.querySelector<HTMLElement>('.pick-card small'),
          ) ?? '',
        );
        return { el, item, game: item.game.id, group: grouped ? item.group : undefined };
      });
      const games = [...new Map(items.map((item) => [item.game.id, item.game])).values()];
      clear(gameFilter, h('option', { value: '' }, 'All games'), ...games.map((game) => h('option', { value: game.id }, game.title)));
      gameFilter.hidden = false;
      const empty = h('p', { class: 'hint' }, 'Nothing of this kind in the library.');
      layout(cells, empty);
      for (const c of cells) io.observe(c.el);
    };

    /** Copies a library file into the game (renaming it if the name is taken). */
    const take = async (item: LibraryItem) => {
      const bytes = await libraryFile(item);
      const existing = project.files.get(item.name);
      let name = item.name;
      if (existing && (existing.length !== bytes.length || existing.some((b, i) => b !== bytes[i])))
        name = project.freeName(item.name.replace(/\..*$/, ''), item.name.split('.').pop()!);
      if (!existing || name !== item.name) project.files.set(name, bytes.slice());
      const itemKind = kindOf(item.name);
      // Pictures of blocks need their colors: a game with no palette gets the one they came with.
      const extras: string[] = [];
      if (['bbl', 'mbl', 'cbl', 'mon', 'chr', 'map'].includes(itemKind) && !project.files.byExtension('pal').length) {
        const files = await libraryGame(item.game);
        const src = Project.fromFiles(files, item.game.title, `lib-${item.game.id}`).paletteFor(item.name).source;
        if (files.has(src)) {
          project.files.set(src, files.get(src)!.slice());
          extras.push(`its palette ${src.toUpperCase()}`);
        }
      }
      // A backdrop is a window on a GIF picture: bring the picture along.
      if (itemKind === 'bkd') {
        try {
          const gif = normalize(parseBackdrop(bytes).gif);
          if (gif && !project.files.has(gif)) {
            const files = await libraryGame(item.game);
            const pic = files.get(gif);
            if (pic) {
              project.files.set(gif, pic.slice());
              extras.push(`its picture ${gif.toUpperCase()}`);
            }
          }
        } catch {
          /* a backdrop that can't be read just comes alone */
        }
      }
      toast(`Copied ${name.toUpperCase()}${extras.length ? ` and ${extras.join(' and ')}` : ''} from ${item.game.title}.`);
      close(name);
    };

    const makeNew = () => {
      const t = templateFor(kind);
      if (!t) return;
      const name = project.freeName(project.gam.replace(/\.gam$/, ''), kind);
      project.files.set(name, t.make(project));
      if (kind === 'map') toast('To generate a level layout, open this map and choose Generate in its Blocks panel.');
      close(name);
    };

    const showPresets = async () => {
      const me = ++shown;
      search.disabled = true;
      io?.disconnect();
      layout([], h('p', { class: 'hint' }, 'Loading palette templates…'));
      const { PALETTE_PRESETS, createPalettePreset } = await import('./palettePresets');
      if (me !== shown || !grid.isConnected) return;
      search.disabled = false;
      layout(
        PALETTE_PRESETS.map((preset) => {
          const palette = createPalettePreset(preset.id);
          const cols = Math.ceil(Math.sqrt(preset.entries));
          const rows = Math.ceil(preset.entries / cols);
          const thumb = h('canvas', { class: 'thumb pixel', 'aria-hidden': 'true' });
          paintIndexed(
            thumb,
            Uint8Array.from({ length: cols * rows }, (_, i) => (i < preset.entries ? i : 0)),
            cols,
            rows,
            palette,
          );
          return {
            el: card(preset.name, thumb, `${preset.stem.toUpperCase()}.PAL · ${preset.description}`, () => {
              const name = project.freeName(preset.stem, 'pal');
              project.files.set(name, createPalettePreset(preset.id));
              close(name);
            }),
          };
        }),
        null,
      );
    };

    const upload = async () => {
      const list = await pickFiles({ multiple: false, accept: kinds.map((k) => `.${k}`).join(',') });
      const f = list[0];
      if (!f) return;
      const name = normalize(f.name);
      importedNameNote(f.name, name, toast);
      const bytes = new Uint8Array(await f.arrayBuffer());
      project.files.set(name, bytes);
      (await import('./bigVocWarning')).warnBigVocs([[name, bytes]]);
      close(name);
    };

    const setTab = (t: 'mine' | 'library' | 'originals' | 'starters' | 'presets') => {
      stopPreview();
      sourceGame = '';
      gameFilter.hidden = true;
      [...tabs.children].forEach((b) => {
        const selected = (b as HTMLElement).dataset.source === t;
        b.setAttribute('aria-selected', String(selected));
        (b as HTMLElement).tabIndex = selected ? 0 : -1;
      });
      if (t === 'mine') showMine();
      else if (t === 'presets') void showPresets();
      else void showLibrary(t === 'library' ? 'cd' : t);
    };
    if (!opts.adding) tabs.append(h('button', { role: 'tab', 'data-source': 'mine', onclick: () => setTab('mine') }, 'This game'));
    const presets = kind === 'pal' && kinds.length === 1;
    if (presets) tabs.append(h('button', { role: 'tab', 'data-source': 'presets', onclick: () => setTab('presets') }, 'Ready-made palettes'));
    tabs.append(h('button', { role: 'tab', 'data-source': 'library', onclick: () => setTab('library') }, '📀 Library (CD samples)'));
    tabs.append(h('button', { role: 'tab', 'data-source': 'originals', onclick: () => setTab('originals') }, 'Sandbox & Bizarre'));
    tabs.append(h('button', { role: 'tab', 'data-source': 'starters', onclick: () => setTab('starters') }, 'Starters'));
    tabs.addEventListener('keydown', (event) => {
      const buttons = [...tabs.querySelectorAll<HTMLButtonElement>('[role=tab]')];
      const current = buttons.findIndex((button) => button === document.activeElement);
      const next =
        event.key === 'ArrowRight'
          ? current + 1
          : event.key === 'ArrowLeft'
            ? current - 1
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : undefined;
      if (current < 0 || next === undefined) return;
      event.preventDefault();
      const button = buttons[(next + buttons.length) % buttons.length];
      button.click();
      button.focus();
    });
    setTab(opts.adding ? (presets ? 'presets' : 'library') : 'mine');
    return h(
      'div',
      { class: 'file-picker' },
      h(
        'div',
        { class: 'pick-bar' },
        tabs,
        gameFilter,
        h('span', { class: 'spacer' }),
        templateFor(kind) ? h('button', { class: 'primary', onclick: makeNew }, `+ New ${KIND_LABELS[kind].toLowerCase().replace(/s$/, '')}`) : null,
        h('button', { onclick: () => void upload() }, '⬆ From my computer…'),
        ...(opts.actions ?? []).map((a) =>
          h(
            'button',
            {
              onclick: async () => {
                stopPreview();
                const name = await a.run();
                if (name) close(name);
              },
            },
            a.label,
          ),
        ),
      ),
      h('label', { class: 'field pick-search' }, h('span', null, 'Find a file or game'), search),
      grouped ? filters : null,
      grid,
    );
  });
}

/**
 * A file slot shown as its thumbnail and name, with buttons to choose another (the
 * visual picker) and to edit it. Replaces drop-down lists of file names.
 */
export function fileField(
  project: Project,
  label: string,
  kinds: FileKind[],
  get: () => string,
  set: (name: string) => void,
  opts: { allowNone?: boolean; title?: string; noneLabel?: [string, string] } = {},
): HTMLElement {
  const body = h('div', { class: 'file-field-body' });
  const render = () => {
    const name = get();
    const exists = !!name && project.files.has(name);
    clear(
      body,
      h(
        'button',
        {
          class: 'file-field-choose',
          title: `Choose ${label.toLowerCase()}`,
          onclick: async () => {
            const picked = await pickFile(project, kinds[0], {
              kinds,
              current: name,
              allowNone: opts.allowNone ?? true,
              noneLabel: opts.noneLabel,
              title: label,
            });
            if (picked === undefined) return;
            set(picked);
            render();
          },
        },
        exists
          ? fileThumb(name, project.files.get(name), {
              files: project.files,
              gam: project.gam,
              palette: project.shownPalette(name),
              patches: companionPatches(project.companion, project.gam),
            })
          : h('span', { class: 'thumb icon' }, name ? '⚠' : '＋'),
        h(
          'span',
          { class: 'file-field-name' },
          name ? name.toUpperCase() : (opts.noneLabel?.[0] ?? 'none'),
          name && !exists ? h('small', null, ' (missing)') : null,
        ),
      ),
      exists
        ? h('a', { class: 'file-field-edit', href: `#/p/${project.id}/${encodeURIComponent(name)}`, title: `Edit ${name}`, 'aria-label': `Edit ${name}` }, '✎')
        : null,
    );
  };
  render();
  return h('div', { class: 'field file-field', title: opts.title }, h('span', null, label), body);
}
