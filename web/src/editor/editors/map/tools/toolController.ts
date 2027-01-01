// The map editor's newer tools: line, rectangle, select (copy, cut, paste), terrain, stamp and building, with their side panel.
import { h, clear, promptText, confirmDialog, toast, selectField } from '../../../core/ui';
import { scenesUsing } from '../../../shell/assetUsedBy';
import { blockCanvas } from '../../../core/draw';
import type { Project } from '../../../core/project';
import { newId } from '../../../../project/storage';
import { nativeCell } from '../mapWrap';
import { MLEN, MWID } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import type { Block } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import type { Palette } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import { lineCells, rectCells, spanRect, type Cell } from './cellOps';
import { paintTerrain, pickBlock, type Terrain } from './autotile';
import { assembleBuilding, placeGrid, type Building } from './building';
import { mirrors, stampRows, transformStamp, type Mirrors, type Stamp, type Transform } from './stamps';
import { captureSelection, polygonSelection, selectionCells, type MapSelection } from './selection';
import { saveMapGroup } from './mapGroup';
import { getClip, setClip } from './clipboard';
import { loadBrushes, saveBrush } from './brushStore';
import { renderBrushPanel } from './brushPanel';
import { editTerrain } from './terrainSetup';
import { editBuilding } from './buildingSetup';
import { drawPreview, type SetupCtx } from './setupKit';
import type { OverlayState } from './overlay';
import { blockLabel } from '../../blocks/blockNames';

export type ToolMode = 'line' | 'rect' | 'select' | 'terrain' | 'stamp' | 'building' | 'paste';

/** What the tools need from the map editor. */
interface MapHost {
  project: Project;
  blocksArr: Uint8Array;
  bbl: () => string;
  blocks: () => Block[];
  palette: () => Palette;
  imgs: () => HTMLCanvasElement[];
  brush: () => number;
  wrap?: () => boolean;
  /** Call before a change, for undo. */
  remember: () => void;
  /** Cells changed (indexes): draw them and save. */
  changed: (cells: number[]) => void;
  overlay: OverlayState;
  drawOverlay: () => void;
  /** Switch the editor to a tool (the toolbar follows). */
  setMode: (m: ToolMode) => void;
}

type Shape = Pick<Stamp, 'w' | 'h' | 'cells'>;

function matchingStamps(stamps: Stamp[], name: string, exceptId?: string): Stamp[] {
  const key = name.trim().toLowerCase();
  return stamps.filter((stamp) => stamp.id !== exceptId && stamp.name.trim().toLowerCase() === key);
}

export class MapTools {
  mode: ToolMode | undefined;
  private start?: Cell;
  private gestureBase?: Cell;
  private last?: Cell;
  private down = false;
  private erase = false;
  private outline = false;
  private selectionShape: 'rect' | 'polygon' = 'rect';
  private polygon: Cell[] = [];
  private terrainId?: string;
  private stampId?: string;
  private buildingId?: string;
  /** The stamp (or pasted blocks) as it will be placed: flipped or turned. */
  private held?: Shape;
  private mirrorCache?: { blocks: Block[]; m: Mirrors };

  constructor(
    private host: MapHost,
    readonly panel: HTMLElement,
  ) {}

  private get ctx(): SetupCtx {
    return {
      blocks: this.host.blocks(),
      palette: this.host.palette(),
      imgs: this.host.imgs(),
      name: (index) => blockLabel(this.host.project, this.host.bbl(), index),
    };
  }

  private get mirrors(): Mirrors {
    const blocks = this.host.blocks();
    if (this.mirrorCache?.blocks !== blocks) this.mirrorCache = { blocks, m: mirrors(blocks) };
    return this.mirrorCache.m;
  }

  terrains = () => loadBrushes<Terrain>(this.host.project, this.host.bbl(), 'terrains');
  stamps = () => loadBrushes<Stamp>(this.host.project, this.host.bbl(), 'stamps');
  buildings = () => loadBrushes<Building>(this.host.project, this.host.bbl(), 'buildings');

  /** Called when the editor switches tools (undefined: a tool of its own). */
  enter(mode: ToolMode | undefined): void {
    this.mode = mode;
    this.start = this.last = this.gestureBase = undefined;
    this.down = false;
    if (mode === 'stamp') this.held = this.stamps().find((s) => s.id === this.stampId);
    if (mode === 'paste') this.held = getClip();
    if (mode !== 'select') {
      this.host.overlay.selection = undefined;
      this.polygon = [];
    }
    this.host.overlay.ghost = undefined;
    this.host.overlay.outline = undefined;
    if (this.polygon.length) this.previewPolygon();
    this.host.drawOverlay();
    this.renderPanel();
  }

  private get wrapped(): boolean {
    return !!this.host.wrap?.();
  }

  /** Keep the physical drag direction, while bounding a gesture to one native map per axis. */
  private pointer(p: Cell, begin = false): Cell {
    if (!this.wrapped) return p;
    const polygon = this.mode === 'select' && this.selectionShape === 'polygon' && this.polygon.length > 0;
    if (begin && !polygon) this.gestureBase = { x: Math.floor(p.x / MLEN) * MLEN, y: Math.floor(p.y / MWID) * MWID };
    if (!begin && !this.down && !polygon) return nativeCell(p);
    const base = this.gestureBase ?? { x: 0, y: 0 };
    const at = { x: p.x - base.x, y: p.y - base.y };
    const first = this.start ?? this.polygon[0];
    return first
      ? { x: Math.max(first.x - MLEN + 1, Math.min(first.x + MLEN - 1, at.x)), y: Math.max(first.y - MWID + 1, Math.min(first.y + MWID - 1, at.y)) }
      : at;
  }

  // ---- pointer -------------------------------------------------------------------------

  pointerDown(p: Cell, button: number): void {
    const m = this.mode;
    if (!m) return;
    p = this.pointer(p, true);
    if (m === 'select' && this.selectionShape === 'polygon') {
      if (button !== 0) return;
      const first = this.polygon[0],
        last = this.polygon.at(-1);
      if (this.polygon.length >= 3 && first.x === p.x && first.y === p.y) {
        this.finishPolygon();
        return;
      }
      if (last?.x === p.x && last.y === p.y) return;
      this.host.overlay.selection = undefined;
      this.polygon.push(p);
      this.previewPolygon();
      this.renderPanel();
      return;
    }
    this.down = true;
    this.start = this.last = p;
    if (m === 'terrain') {
      const t = this.terrain();
      if (!t) return this.noBrush();
      this.host.remember();
      this.host.changed(paintTerrain(this.host.blocksArr, t, [p], this.erase || button === 2, MLEN, MWID, this.wrapped));
    } else if (m === 'stamp' || m === 'paste') {
      if (!this.held) return this.noBrush();
      this.ghostAt(p);
    } else this.preview(p);
  }

  pointerMove(p: Cell, buttons: number): void {
    const m = this.mode;
    if (!m) return;
    p = this.pointer(p);
    if (m === 'select' && this.selectionShape === 'polygon' && this.polygon.length) {
      this.previewPolygon(p);
      return;
    }
    if (!this.down) {
      if ((m === 'stamp' || m === 'paste') && this.held) this.ghostAt(p);
      return;
    }
    if (m === 'terrain') {
      const t = this.terrain();
      if (t && this.last)
        this.host.changed(paintTerrain(this.host.blocksArr, t, lineCells(this.last, p).slice(1), this.erase || (buttons & 2) !== 0, MLEN, MWID, this.wrapped));
    } else if (m === 'stamp' || m === 'paste') this.ghostAt(p);
    else this.preview(p);
    this.last = p;
  }

  pointerUp(p: Cell): void {
    const m = this.mode;
    if (!m || !this.down) return;
    p = this.pointer(p);
    this.down = false;
    const a = this.start ?? p;
    const r = spanRect(a, p);
    const blocks = this.host.blocksArr;
    if (m === 'line' || m === 'rect') {
      this.host.remember();
      const cells = m === 'line' ? lineCells(a, p) : rectCells(r, this.outline);
      const changed: number[] = [];
      for (const c of cells) {
        const at = this.wrapped ? nativeCell(c) : c;
        const i = at.y * MLEN + at.x;
        if (blocks[i] !== this.host.brush()) ((blocks[i] = this.host.brush()), changed.push(i));
      }
      this.host.overlay.outline = undefined;
      this.host.overlay.ghost = undefined;
      this.host.changed(changed);
    } else if (m === 'select') {
      this.host.overlay.outline = undefined;
      this.host.overlay.selection = this.wrapped ? { ...r, wrap: true } : r;
      this.renderPanel();
    } else if (m === 'building') {
      const b = this.building();
      this.host.overlay.ghost = undefined;
      if (!b) return this.noBrush();
      this.host.remember();
      this.host.changed(placeGrid(blocks, assembleBuilding(b, r.w, r.h), r.x, r.y, MLEN, MWID, this.wrapped));
    } else if ((m === 'stamp' || m === 'paste') && this.held) {
      const at = this.anchor(p, this.held);
      this.host.remember();
      this.host.changed(placeGrid(blocks, stampRows(this.held), at.x, at.y, MLEN, MWID, this.wrapped));
      this.ghostAt(p);
      return;
    }
    this.host.drawOverlay();
  }

  /** The pointer left the map: drop the ghost. */
  leave(): void {
    if (this.down) return;
    this.host.overlay.ghost = undefined;
    this.host.drawOverlay();
  }

  private preview(p: Cell): void {
    const a = this.start ?? p;
    const r = spanRect(a, p);
    const o = this.host.overlay;
    if (this.mode === 'line') o.outline = { cells: lineCells(a, p) };
    else if (this.mode === 'rect') {
      const rows = Array.from({ length: r.h }, () => Array<number>(r.w).fill(-1));
      for (const cell of rectCells(r, this.outline)) rows[cell.y - r.y][cell.x - r.x] = this.host.brush();
      o.ghost = { x: r.x, y: r.y, rows, ok: true };
      o.outline = { rect: r };
    } else if (this.mode === 'select') o.outline = { rect: r };
    else if (this.mode === 'building') {
      const b = this.building();
      o.ghost = b ? { x: r.x, y: r.y, rows: assembleBuilding(b, r.w, r.h), ok: true } : undefined;
      o.outline = { rect: r };
    }
    this.host.drawOverlay();
  }

  private previewPolygon(pointer?: Cell): void {
    const points = pointer ? [...this.polygon, pointer] : this.polygon;
    const cells: Cell[] = [];
    for (let i = 1; i < points.length; i++) cells.push(...lineCells(points[i - 1], points[i]));
    if (points.length > 2) cells.push(...lineCells(points.at(-1)!, points[0]));
    if (points.length === 1) cells.push(points[0]);
    this.host.overlay.outline = cells.length ? { cells } : undefined;
    this.host.drawOverlay();
  }

  /** Returns whether Enter/double-click belongs to a pending polygon gesture. */
  finishPolygon(): boolean {
    if (this.mode !== 'select' || this.selectionShape !== 'polygon' || !this.polygon.length) return false;
    const origin = this.wrapped ? { x: Math.min(...this.polygon.map((p) => p.x)), y: Math.min(...this.polygon.map((p) => p.y)) } : { x: 0, y: 0 };
    const points = this.polygon.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y }));
    const selected = this.wrapped
      ? polygonSelection(points, Math.max(...points.map((p) => p.x)) + 1, Math.max(...points.map((p) => p.y)) + 1)
      : polygonSelection(points);
    if (selected && this.wrapped) {
      selected.x += origin.x;
      selected.y += origin.y;
      selected.cells = selected.cells?.map((p) => ({ x: p.x + origin.x, y: p.y + origin.y }));
      selected.wrap = true;
    }
    if (!selected) {
      toast('Choose at least three corners that enclose an area.', 'error');
      return true;
    }
    this.host.overlay.selection = selected;
    this.host.overlay.outline = undefined;
    this.polygon = [];
    this.host.drawOverlay();
    this.renderPanel();
    return true;
  }

  removePolygonCorner(): boolean {
    if (!this.polygon.length) return false;
    this.polygon.pop();
    this.previewPolygon();
    this.renderPanel();
    return true;
  }

  private anchor(p: Cell, s: Shape): Cell {
    return { x: p.x - ((s.w - 1) >> 1), y: p.y - ((s.h - 1) >> 1) };
  }

  private ghostAt(p: Cell): void {
    if (!this.held) return;
    const at = this.anchor(p, this.held);
    this.host.overlay.ghost = { ...at, rows: stampRows(this.held), ok: true };
    this.host.drawOverlay();
  }

  private noBrush(): void {
    this.down = false;
    const what = this.mode === 'terrain' ? 'a terrain' : this.mode === 'building' ? 'a building' : this.mode === 'paste' ? 'something copied' : 'a stamp';
    toast(`Choose or make ${what} first (in the panel beside the map).`, 'error');
  }

  private terrain = () => this.terrains().find((t) => t.id === this.terrainId);
  private building = () => this.buildings().find((b) => b.id === this.buildingId);

  // ---- selection -----------------------------------------------------------------------

  get selection(): MapSelection | undefined {
    return this.host.overlay.selection;
  }

  copy(cut = false): void {
    const r = this.selection;
    if (!r) return toast('Select an area first (the Select tool).', 'error');
    setClip({ ...captureSelection(this.host.blocksArr, r), bbl: this.host.bbl() });
    if (cut) this.fillSelection();
    toast(`${cut ? 'Cut' : 'Copied'} ${selectionCells(r).length} blocks. Paste them on any map with Ctrl+V.`);
  }

  paste(): void {
    if (!getClip()) return toast('Nothing copied yet: select an area and copy it first.', 'error');
    this.host.setMode('paste');
  }

  /** Fills the selection with the chosen block (cut, Delete). */
  fillSelection(): void {
    const r = this.selection;
    if (!r) return;
    this.host.remember();
    const changed: number[] = [];
    for (const { x, y } of selectionCells(r)) {
      const at = r.wrap ? nativeCell({ x, y }) : { x, y };
      const index = at.y * MLEN + at.x;
      if (this.host.blocksArr[index] !== this.host.brush()) {
        this.host.blocksArr[index] = this.host.brush();
        changed.push(index);
      }
    }
    this.host.changed(changed);
  }

  async saveStamp(): Promise<void> {
    const r = this.selection;
    if (!r) return toast('Select an area first, then save it as a stamp.', 'error');
    const name = await promptText('Save as a stamp', 'Name (e.g. House, Tree)', 'Stamp');
    if (!name) return;
    const stamps = this.stamps();
    const matches = matchingStamps(stamps, name);
    const same = matches[0];
    const message =
      same && matches.length > 1
        ? `${matches.length} stamps share this name. Replace the first match (stamp ${stamps.indexOf(same) + 1} in the list, ${same.w} × ${same.h} blocks)? The other matches and places already stamped keep their blocks.`
        : `Replace the stamp “${same?.name}” with this selection? Places already stamped keep their blocks.`;
    if (same && !(await confirmDialog('Replace stamp', message, 'Replace'))) return;
    const s: Stamp = { id: same?.id ?? newId(), name, ...captureSelection(this.host.blocksArr, r) };
    saveBrush(this.host.project, this.host.bbl(), 'stamps', s);
    this.stampId = s.id;
    toast(same ? `Replaced the stamp “${name}”.` : `Saved the stamp “${name}”. Place it with the Stamp tool.`);
    this.host.setMode('stamp');
  }

  /** Esc: drop the selection or what is being placed. */
  cancel(): boolean {
    if (this.mode === 'paste') {
      this.host.setMode('select');
      return true;
    }
    if (this.down || this.host.overlay.selection || this.host.overlay.ghost || this.host.overlay.outline) {
      this.down = false;
      this.polygon = [];
      this.start = this.last = undefined;
      this.host.overlay.selection = this.host.overlay.ghost = this.host.overlay.outline = undefined;
      this.host.drawOverlay();
      if (this.mode === 'select') this.renderPanel();
      return true;
    }
    return false;
  }

  turn(t: Transform): void {
    if (!this.held) return;
    const next = transformStamp(this.held, t, this.mirrors);
    if (!next) return toast('Some of these blocks have no mirror image in this set, so it can only be placed as it is.', 'error');
    this.held = next;
    this.host.overlay.ghost = undefined;
    this.host.drawOverlay();
  }

  // ---- the side panel ------------------------------------------------------------------

  renderPanel(): void {
    const m = this.mode;
    const p = this.panel;
    p.hidden = !m || m === 'line';
    if (p.hidden) return clear(p);
    const head = (t: string) => h('strong', null, t);
    if (m === 'rect') {
      const box = h('input', { type: 'checkbox', checked: this.outline, onchange: () => (this.outline = box.checked) });
      return clear(p, head('Rectangle'), h('label', { class: 'check' }, box, h('span', null, 'Outline only')));
    }
    if (m === 'select' || m === 'paste') {
      const selected = this.selection;
      const has = !!selected;
      return clear(
        p,
        head(m === 'paste' ? 'Paste' : 'Selection'),
        m === 'select'
          ? selectField(
              'Selection shape',
              [
                ['rect', 'Rectangle'],
                ['polygon', 'Polygon'],
              ],
              () => this.selectionShape,
              (shape) => {
                this.selectionShape = shape;
                this.polygon = [];
                this.down = false;
                this.host.overlay.selection = this.host.overlay.ghost = this.host.overlay.outline = undefined;
                this.host.drawOverlay();
                this.renderPanel();
              },
            )
          : null,
        m === 'select' && this.selectionShape === 'polygon'
          ? h('button', { type: 'button', disabled: this.polygon.length < 3, onclick: () => this.finishPolygon() }, 'Finish polygon (Enter)')
          : null,
        h(
          'p',
          { class: 'meta' },
          m === 'paste'
            ? 'Click where the copied blocks go (Esc stops).'
            : has
              ? `${selectionCells(selected).length} blocks selected in a ${selected.w}×${selected.h} area.`
              : this.selectionShape === 'polygon'
                ? 'Click corners. Double-click, click the first corner or press Enter to finish. Backspace removes a corner; Escape cancels.'
                : 'Drag over the map to select blocks.',
        ),
        h(
          'div',
          { class: 'toolbar mt-brush-actions' },
          h('button', { type: 'button', disabled: !has, onclick: () => this.copy(), title: 'Copy (Ctrl+C)' }, '⧉ Copy'),
          h('button', { type: 'button', disabled: !has, onclick: () => this.copy(true), title: 'Cut (Ctrl+X): leaves the chosen block' }, '✂ Cut'),
          h('button', { type: 'button', disabled: !getClip(), onclick: () => this.paste(), title: 'Paste (Ctrl+V), on this map or another' }, '📋 Paste'),
          h(
            'button',
            { type: 'button', disabled: !has, onclick: () => void this.saveStamp(), title: 'Keep these blocks as a stamp to place again' },
            '★ Save as stamp',
          ),
          h(
            'button',
            {
              type: 'button',
              disabled: !has,
              title: 'Keep this picture as a block group to edit together in the background block editor',
              onclick: () => {
                const area = this.selection;
                if (area) void saveMapGroup(this.host.project, this.host.bbl(), this.host.blocksArr, area, this.host.blocks().length);
              },
            },
            '▦ Save as block group',
          ),
          h('button', { type: 'button', disabled: !has, onclick: () => this.fillSelection(), title: 'Fill with the chosen block (Delete)' }, '▣ Fill'),
        ),
        m === 'paste' ? this.turnBar() : null,
      );
    }
    if (m === 'terrain') {
      const list = this.terrains();
      if (!list.some((t) => t.id === this.terrainId)) this.terrainId = list[0]?.id;
      const box = h('input', { type: 'checkbox', checked: this.erase, onchange: () => (this.erase = box.checked) });
      const host = h('div', { class: 'stack' });
      renderBrushPanel(host, {
        ...this.brushOwner(),
        kind: 'terrains',
        items: list,
        selected: this.terrainId,
        empty: 'No terrains yet. Make one from blocks you have: its fill, edges and corners.',
        thumb: (t) => this.thumb(t.tiles[t.kind === 'edges' ? 4 : 0] >= 0 ? t.tiles[t.kind === 'edges' ? 4 : 0] : pickBlock(t, 0xff)),
        onSelect: (t) => ((this.terrainId = t.id), this.renderPanel()),
        onNew: () => void this.editTerrain(),
        onEdit: (t) => void this.editTerrain(t),
        onDelete: (t) => (saveBrush(this.host.project, this.host.bbl(), 'terrains', t, true), this.renderPanel()),
      });
      return clear(
        p,
        head('Terrains'),
        host,
        h('label', { class: 'check', title: 'Or right-click' }, box, h('span', null, 'Erase (back to the ground block)')),
      );
    }
    if (m === 'stamp') {
      const list = this.stamps();
      if (!list.some((s) => s.id === this.stampId)) {
        this.stampId = list[0]?.id;
        this.held = list[0];
      }
      const host = h('div', { class: 'stack' });
      renderBrushPanel(host, {
        ...this.brushOwner(),
        kind: 'stamps',
        items: list,
        selected: this.stampId,
        empty: 'No stamps yet. Use Select to drag over a house or a tree, then “Save as stamp”.',
        thumb: (s) => this.shapeThumb(s),
        onSelect: (s) => ((this.stampId = s.id), (this.held = s), this.renderPanel()),
        onNew: () => this.host.setMode('select'),
        onEdit: (s) => this.renameStamp(s),
        onDelete: (s) => (saveBrush(this.host.project, this.host.bbl(), 'stamps', s, true), this.renderPanel()),
      });
      return clear(p, head('Stamps'), host, this.turnBar());
    }
    if (m === 'building') {
      const list = this.buildings();
      if (!list.some((b) => b.id === this.buildingId)) this.buildingId = list[0]?.id;
      const host = h('div', { class: 'stack' });
      renderBrushPanel(host, {
        ...this.brushOwner(),
        kind: 'buildings',
        items: list,
        selected: this.buildingId,
        empty: 'No buildings yet. Make one from its parts (roof, walls, door, window), then drag out a rectangle to build it any size.',
        thumb: (b) => this.shapeThumb({ w: 3, h: 3, cells: assembleBuilding(b, 3, 3).flat() }),
        onSelect: (b) => ((this.buildingId = b.id), this.renderPanel()),
        onNew: () => void this.editBuilding(),
        onEdit: (b) => void this.editBuilding(b),
        onDelete: (b) => (saveBrush(this.host.project, this.host.bbl(), 'buildings', b, true), this.renderPanel()),
      });
      return clear(p, head('Buildings'), host);
    }
  }

  private brushOwner() {
    const blockSet = this.host.bbl();
    const sceneCount = scenesUsing([blockSet], (file) => this.host.project.usesOf(file));
    return { blockSet, sceneCount };
  }

  private turnBar(): HTMLElement {
    const can = (t: Transform) => !!this.held && !!transformStamp(this.held, t, this.mirrors);
    const btn = (t: Transform, label: string, title: string) =>
      h(
        'button',
        {
          type: 'button',
          disabled: !can(t),
          title: can(t) ? title : `${title}: these blocks have no mirror images in this set`,
          onclick: () => (this.turn(t), this.renderPanel()),
        },
        label,
      );
    return h(
      'div',
      { class: 'toolbar mt-brush-actions', role: 'group', 'aria-label': 'Flip or turn before placing' },
      btn('flipH', '⇋ Flip', 'Flip left to right'),
      btn('flipV', '⇵ Flip', 'Flip upside down'),
      btn('rotate', '↻ Turn', 'Turn a quarter clockwise'),
    );
  }

  private thumb(block: number): HTMLCanvasElement {
    const b = this.host.blocks()[block];
    return b ? blockCanvas(b.pixels, this.host.palette()) : h('canvas', { width: 20, height: 20 });
  }

  private shapeThumb(s: Shape): HTMLCanvasElement {
    const c = h('canvas', { class: 'pixel' });
    drawPreview(c, this.ctx, stampRows(s), 0, Math.max(2, Math.floor(40 / Math.max(s.w, s.h))));
    return c;
  }

  /** The block erasing a terrain should leave: the most common block on the map. */
  private ground(): number {
    const n = new Uint32Array(256);
    for (const b of this.host.blocksArr) n[b]++;
    return n.indexOf(Math.max(...n));
  }

  private async editTerrain(t?: Terrain): Promise<void> {
    const out = await editTerrain(this.ctx, t, this.ground());
    if (!out) return;
    saveBrush(this.host.project, this.host.bbl(), 'terrains', out);
    this.terrainId = out.id;
    this.renderPanel();
  }

  async renameStamp(stamp: Stamp): Promise<void> {
    const name = await promptText('Rename stamp', 'Name', stamp.name);
    if (!name) return;
    const matches = matchingStamps(this.stamps(), name, stamp.id);
    if (matches.length) {
      const message = `${matches.length + 1} stamps would share the name “${name}”. Rename “${stamp.name}” anyway?`;
      if (!(await confirmDialog('Rename stamp', message, 'Rename'))) return;
    }
    saveBrush(this.host.project, this.host.bbl(), 'stamps', { ...stamp, name });
    this.renderPanel();
  }

  private async editBuilding(b?: Building): Promise<void> {
    const out = await editBuilding(this.ctx, b, this.ground());
    if (!out) return;
    saveBrush(this.host.project, this.host.bbl(), 'buildings', out);
    this.buildingId = out.id;
    this.renderPanel();
  }
}
