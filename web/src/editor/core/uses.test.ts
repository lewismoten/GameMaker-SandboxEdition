// "What uses this?": block uses in maps, chains, monsters and heroes; colors in blocks.
import { describe, expect, it, vi } from 'vitest';
import { Machine } from '@lewismoten/gamemaker-sandbox-engine/engine/machine';
import { showGraphic } from '@lewismoten/gamemaker-sandbox-engine/engine/showGraphic';
import { GameFiles } from '../../project/files';
import { headlessCanvas } from '../../walkthrough/runtime';
import { emptyCompanion } from '../../project/companion';
import { normalizeScene, sceneFiles } from '../editors/animation/scene/sceneModel';
import { Project } from './project';
import { blockUses, colorUses, embeddedFiles, fileUses, listRuns, partners, sceneUsageIndex, sceneUses } from './uses';
import { sceneSlotCounts } from './sceneReferences';
import { newGame, emptyScene, serializeGame, ADVTYPE } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { newBlockSet, serializeBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { newMap, serializeMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { newMonsterSet, serializeMonsters } from '@lewismoten/gamemaker-sandbox-engine/formats/monster';
import { defaultPalette, serializePalette } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import { serializeBackdrop, serializeSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { categorySceneCounter } from '../shell/assetUsedBy';
import { assetGames } from '../shell/gameProject';

function project(): Project {
  const game = newGame('Test');
  const lvl = emptyScene(ADVTYPE);
  lvl.desc = 'Meadow';
  lvl.files[0] = 'day.pal';
  lvl.files[1] = 'one.map';
  lvl.files[2] = 'land.bbl';
  lvl.files[3] = 'foes.mon';
  lvl.files[4] = 'foes.mbl';
  game.scenes.push(lvl);
  const bbl = newBlockSet('bbl');
  bbl[3].pixels.fill(77);
  bbl[4].pixels[0] = 77;
  bbl[9].nextBl = 3;
  const map = newMap();
  map.blocks.fill(0);
  map.blocks.fill(3, 0, 42);
  const mons = newMonsterSet();
  mons[5].used = 1;
  mons[5].pic[0] = [7, 3];
  mons[5].pic[1] = [100, 0];
  mons[5].pic[2] = [8, 3]; // after the end marker: not shown
  const files = new GameFiles([
    ['intro.fli', new Uint8Array()],
    ['test.gam', serializeGame(game)],
    ['day.pal', serializePalette(defaultPalette())],
    ['one.map', serializeMap(map)],
    ['land.bbl', serializeBlocks(bbl)],
    ['foes.mon', serializeMonsters(mons)],
    ['foes.mbl', serializeBlocks(newBlockSet('mbl'))],
  ]);
  return new Project('t', 'Test', 'test.gam', files);
}

describe('uses', () => {
  it('names the scene slots that use a file', () => {
    expect(sceneUses(project(), 'one.map').map((u) => u.text)).toEqual(['Meadow · map']);
  });

  it('keeps the first scene for each graphics set without rescanning earlier partners', () => {
    const p = project();
    const scenes = p.game().scenes;
    const expected = Array.from({ length: 120 }, (_, i) => {
      const file = `gfx${i}.cbl`;
      p.files.set(file, new Uint8Array());
      const scene = emptyScene(ADVTYPE);
      scene.files[5] = 'HERO.CHR';
      scene.files[6] = file.toUpperCase();
      const first = scenes.push(scene) - 1;
      return { scene: first, file };
    });
    const repeat = emptyScene(ADVTYPE);
    repeat.files[5] = 'hero.chr';
    repeat.files[6] = expected[0].file;
    scenes.push(repeat);

    // Count predicate visits during lookup so the work bound is independent of timing.
    let visits = 0;
    const some = Array.prototype.some;
    const spy = vi.spyOn(Array.prototype, 'some').mockImplementation(function (this: unknown[], predicate, thisArg) {
      return some.call(this, (value, i, array) => {
        visits++;
        return predicate.call(thisArg, value, i, array);
      });
    });
    let result;
    try {
      result = partners(p, 'hero.chr', 5, 6);
    } finally {
      spy.mockRestore();
    }
    expect(result).toEqual(expected);
    expect(visits).toBeLessThanOrEqual(scenes.length);
  });

  it('finds a background block on maps and in chains', () => {
    const u = blockUses(project(), 'land.bbl', 3);
    expect(u[0]).toMatchObject({ file: 'one.map', count: 42 });
    expect(u[1].text).toBe('Block 9 changes into it');
  });

  it('finds monster blocks up to the end of the animation', () => {
    const p = project();
    expect(blockUses(p, 'foes.mbl', 7)[0].text).toBe('foes.mon: monster 5');
    expect(blockUses(p, 'foes.mbl', 8)).toEqual([]);
  });

  it('lists the blocks that paint with a color', () => {
    expect(colorUses(project(), 'day.pal', 77).map((u) => u.text)).toEqual(['land.bbl: blocks 3–4']);
    expect(listRuns([1, 2, 3, 7, 9, 10])).toBe('1–3, 7, 9–10');
  });
});

describe('scene uses through lists and backdrops', () => {
  function indirectProject(): Project {
    const game = newGame('Indirect');
    game.scenes[0].desc = 'Opening';
    game.scenes[0].files[0] = 'INTRO.LST';
    game.scenes[1].files[0] = 'VIEW.BKD';
    const files = new GameFiles([
      ['test.gam', serializeGame(game)],
      ['intro.lst', serializeSlideList([{ name: 'photo.gif' }, { name: 'PHOTO.GIF' }, { name: 'clip.fli' }, { name: 'story.txt' }])],
      ['view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' })],
      ['unused.lst', serializeSlideList([{ name: 'unused.gif' }])],
      ...['photo.gif', 'clip.fli', 'story.txt', 'unused.gif'].map((file): [string, Uint8Array] => [file, new Uint8Array()]),
    ]);
    return new Project('t', 'Indirect', 'test.gam', files);
  }

  it('counts each containing slot once for Quick open and attributes the scene path', () => {
    const p = indirectProject();
    expect(sceneSlotCounts(p, ['photo.gif', 'intro.lst', 'unused.gif'])).toEqual(
      new Map([
        ['photo.gif', 2],
        ['intro.lst', 1],
        ['unused.gif', 0],
      ]),
    );
    expect(sceneUses(p, 'PHOTO.GIF')).toEqual([
      { file: 'test.gam', text: 'Opening · title graphic via intro.lst', count: 1, scene: 0, reference: 'indirect' },
      { file: 'test.gam', text: 'Game Won · game won graphic via view.bkd', count: 1, scene: 1, reference: 'indirect' },
    ]);
    for (const file of ['clip.fli', 'story.txt']) {
      expect(sceneUses(p, file)).toEqual([{ file: 'test.gam', text: 'Opening · title graphic via intro.lst', count: 1, scene: 0, reference: 'indirect' }]);
    }
    expect(sceneUses(p, 'unused.gif')).toEqual([]);
  });

  it('keeps Used by references on their containers without duplicating them as direct scene uses', () => {
    const p = indirectProject();
    expect(fileUses(p, 'photo.gif')).toEqual([
      { file: 'intro.lst', text: 'slide show intro.lst', count: 2 },
      { file: 'view.bkd', text: 'backdrop view.bkd', count: 1 },
    ]);
    for (const file of ['clip.fli', 'story.txt']) {
      expect(fileUses(p, file)).toEqual([{ file: 'intro.lst', text: 'slide show intro.lst', count: 1 }]);
    }
    p.game().scenes[0].files[2] = 'photo.gif';
    expect(sceneUses(p, 'photo.gif')).toHaveLength(3);
    expect(fileUses(p, 'photo.gif')).toHaveLength(3);
    expect(fileUses(p, 'photo.gif')[0]).toMatchObject({ file: 'test.gam', scene: 0 });
  });

  it('counts distinct scenes across GAMs and refreshes after a container edit without changing saved bytes', () => {
    const p = indirectProject();
    p.files.set('second.gam', p.files.get('test.gam')!.slice());
    const before = p.files.entries().map(([name, bytes]) => [name, bytes.slice()]);
    const count = categorySceneCounter(assetGames(p));
    expect(count(['photo.gif'])).toBe(4);
    expect(count(['clip.fli'])).toBe(2);
    expect(count(['story.txt'])).toBe(2);
    expect(count(['photo.gif', 'clip.fli', 'story.txt'])).toBe(4);
    expect(count(['unused.gif'])).toBe(0);
    expect(sceneUses(p, 'photo.gif')).toHaveLength(2);
    expect(fileUses(p, 'photo.gif')).toHaveLength(2);
    expect(p.files.entries()).toEqual(before);
    expect(p.companion).toBeUndefined();

    p.files.set('intro.lst', serializeSlideList([{ name: 'replacement.gif' }]));
    const refreshed = categorySceneCounter(assetGames(p));
    expect(refreshed(['photo.gif'])).toBe(2);
    expect(refreshed(['clip.fli', 'story.txt'])).toBe(0);
    expect(refreshed(['replacement.gif'])).toBe(2);
  });

  it('follows a list through a backdrop to its picture while keeping Used by on the immediate owner', () => {
    const p = indirectProject();
    p.game().scenes[1].files[0] = '';
    p.files.set('intro.lst', serializeSlideList([{ name: 'view.bkd' }, { name: 'view.bkd' }]));
    expect(sceneUses(p, 'photo.gif')).toEqual([{ file: 'test.gam', text: 'Opening · title graphic via intro.lst', count: 1, scene: 0, reference: 'indirect' }]);
    expect(categorySceneCounter([p])(['photo.gif', 'view.bkd'])).toBe(1);
    expect(fileUses(p, 'photo.gif')).toEqual([{ file: 'view.bkd', text: 'backdrop view.bkd', count: 1 }]);
  });

  it.each(['scenes', 'another game', 'nested lists', 'unplaced lists'])(
    'finds raw container interpretations from %s without multiplying owner occurrences',
    (placement) => {
      const game = newGame();
      const other = newGame();
      const entries = [{ name: 'a-j.dat.lst' }, { name: 'A_J.DAT.LST' }, { name: 'view.dat.bkd' }];
      if (placement === 'scenes' || placement === 'another game') {
        const root = placement === 'another game' ? other : game;
        root.scenes[0].files[0] = entries[0].name;
        root.scenes[0].files[2] = entries[1].name;
        root.scenes[1].files[0] = entries[2].name;
      } else if (placement === 'nested lists') {
        game.scenes[0].files[0] = 'show.lst';
        game.scenes[1].files[0] = 'SHOW.LST';
      }
      const files = new GameFiles([
        ['test.gam', serializeGame(game)],
        ['other.gam', serializeGame(placement === 'another game' ? other : game)],
        ['show.lst', serializeSlideList(placement === 'scenes' || placement === 'another game' ? [] : entries)],
        ['a_j.dat', serializeSlideList([{ name: 'photo.gif' }, { name: 'PHOTO.GIF' }, { name: 'show.lst' }])],
        ['view.dat', serializeBackdrop({ x: 0, y: 0, gif: 'photo.gif' })],
      ]);
      const p = new Project('t', 'Owners', 'test.gam', files);
      expect(embeddedFiles(p, 'a-j.dat.lst')).toEqual(['photo.gif', 'photo.gif', 'show.lst']);
      expect(embeddedFiles(p, 'view.dat.bkd')).toEqual(['photo.gif']);
      const expected = [
        { file: 'a_j.dat', text: 'slide show a_j.dat', count: 2 },
        { file: 'view.dat', text: 'backdrop view.dat', count: 1 },
      ];
      expect(fileUses(p, 'photo.gif')).toEqual(expected);
      files.set('photo.gif', new Uint8Array());
      expect(fileUses(p, 'photo.gif')).toEqual(expected);
      // The next query must see edited owners rather than retaining an earlier traversal.
      files.set('a_j.dat', serializeSlideList([{ name: 'next.gif' }]));
      expect(fileUses(p, 'photo.gif')).toEqual([expected[1]]);
    },
  );

  it('keeps both list and backdrop interpretations of one stored owner', () => {
    const p = indirectProject();
    p.game().scenes[0].files[0] = 'mixed.lst.bkd';
    p.game().scenes[1].files[0] = 'mixed.lst';
    p.files.set('mixed.lst', new TextEncoder().encode('xxxxphoto.gif\r\n'));
    expect(embeddedFiles(p, 'mixed.lst.bkd')).toEqual(['photo.gif']);
    expect(fileUses(p, 'photo.gif')).toContainEqual({ file: 'mixed.lst', text: 'backdrop mixed.lst', count: 1 });
    expect(fileUses(p, 'xxxxphoto.gif')).toEqual([{ file: 'mixed.lst', text: 'slide show mixed.lst', count: 1 }]);
    // Physical dependencies of unplaced containers remain visible with overlong suffixes.
    expect(embeddedFiles(p, 'view.bkd1')).toEqual(['PHOTO.GIF']);
  });

  it.each([
    { entries: ['inner.lst1'], requests: ['show.lst', 'inner.lst1'], slots: 0 },
    { entries: ['inner.lst1', 'INNER.LST'], requests: ['show.lst', 'inner.lst1', 'inner.lst', 'photo.gif'], slots: 1 },
    { entries: ['inner.lst', 'view.bkd'], requests: ['show.lst', 'inner.lst', 'photo.gif', 'view.bkd', 'photo.gif'], slots: 1 },
    { entries: ['view.dat.bkd'], requests: ['show.lst', 'view.dat.bkd', 'photo.gif'], slots: 1 },
  ])('matches playback when show.lst contains $entries', async ({ entries, requests, slots }) => {
    const game = newGame('Slides');
    game.scenes[0].files[0] = 'show.lst';
    const files = new GameFiles([
      ['test.gam', serializeGame(game)],
      ['show.lst', serializeSlideList(entries.map((name) => ({ name })))],
      ['inner.lst', serializeSlideList([{ name: 'photo.gif' }])],
      ['view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'photo.gif' })],
      ['view.dat', serializeBackdrop({ x: 0, y: 0, gif: 'photo.gif' })],
      ['photo.gif', new Uint8Array()],
    ]);
    const p = new Project('t', 'Slides', 'test.gam', files);
    const machine = new Machine(headlessCanvas(), files, undefined, { frames: 'manual', input: false });
    try {
      const need = vi.spyOn(machine, 'need');
      await expect(showGraphic(machine, 'show.lst', { gamePalette: new Uint8Array(768) })).resolves.toBe(true);
      expect(need.mock.calls.flat()).toEqual(requests);
    } finally {
      machine.destroy();
    }
    for (const name of entries) expect(sceneUses(p, files.resolve(name)!)).toHaveLength(1);
    expect(sceneUses(p, 'photo.gif')).toHaveLength(slots);
    expect(sceneSlotCounts(p, ['photo.gif']).get('photo.gif')).toBe(slots);
  });

  it('keeps slots with different playback extensions separate when they open the same file', () => {
    const p = indirectProject();
    p.game().scenes[0].files[0] = 'view.bkd1';
    p.game().scenes[1].files[0] = 'VIEW.BKD';
    expect(sceneSlotCounts(p, ['view.bkd', 'photo.gif'])).toEqual(
      new Map([
        ['view.bkd', 2],
        ['photo.gif', 1],
      ]),
    );
    expect(sceneUses(p, 'photo.gif').map((use) => use.scene)).toEqual([1]);
  });

  it('rejects a cyclic backdrop interpretation while counting an independent backdrop scene', async () => {
    const game = newGame('Cycle');
    game.scenes[0].files[0] = 'loop.lst';
    game.scenes[1].files[0] = 'loop.lst.bkd';
    const files = new GameFiles([
      ['test.gam', serializeGame(game)],
      ['loop.lst', new TextEncoder().encode('abcdleaf.gif\r\nloop.lst.bkd\r\n')],
      ['leaf.gif', new Uint8Array()],
    ]);
    const p = new Project('t', 'Cycle', 'test.gam', files);
    const machine = new Machine(headlessCanvas(), files, undefined, { frames: 'manual', input: false });
    vi.useFakeTimers();
    try {
      const need = vi.spyOn(machine, 'need');
      const cyclic = expect(showGraphic(machine, 'loop.lst', { gamePalette: new Uint8Array(768) })).rejects.toThrow('Cyclic or excessively nested slide list');
      await vi.runAllTimersAsync();
      await cyclic;
      expect(need.mock.calls.flat()).toEqual(['loop.lst', 'abcdleaf.gif']);

      need.mockClear();
      await expect(showGraphic(machine, 'loop.lst.bkd', { gamePalette: new Uint8Array(768) })).resolves.toBe(true);
      expect(need.mock.calls.flat()).toEqual(['loop.lst.bkd', 'leaf.gif']);
    } finally {
      machine.destroy();
      vi.useRealTimers();
    }
    expect(sceneSlotCounts(p, ['leaf.gif']).get('leaf.gif')).toBe(1);
    expect(sceneUses(p, 'leaf.gif').map((use) => use.scene)).toEqual([1]);
    expect(categorySceneCounter([p])(['leaf.gif'])).toBe(1);
  });

  it('tolerates missing, malformed and cyclic containers', () => {
    const p = indirectProject();
    p.files.set('intro.lst', serializeSlideList([{ name: 'intro.lst' }, { name: 'view.bkd' }]));
    expect(sceneUses(p, 'intro.lst')).toHaveLength(1);
    expect(sceneUses(p, 'view.bkd')).toHaveLength(2);
    expect(sceneUses(p, 'photo.gif')).toHaveLength(2);
    p.files.set('view.bkd', new Uint8Array(1));
    expect(sceneUses(p, 'photo.gif')).toEqual([]);
    p.files.delete('intro.lst');
    expect(sceneUses(p, 'view.bkd')).toHaveLength(1);
    expect(categorySceneCounter([p])(['photo.gif'])).toBe(0);
  });

  it.each([
    { links: 1, slots: 1 },
    { links: 60, slots: 1 }, // backdrop at depth 63: its picture is a terminal load
    { links: 61, slots: 0 }, // backdrop at depth 64: ShowGraphic rejects it
  ])('keeps an independent backdrop path within the depth limit ($links links)', ({ links, slots }) => {
    const p = indirectProject();
    p.game().scenes[1].files[0] = '';
    p.files.set('intro.lst', serializeSlideList([{ name: 'other.lst' }, { name: 'loop.lst' }]));
    p.files.set('other.lst', serializeSlideList([{ name: 'n0.lst' }]));
    for (let i = 0; i < links; i++) p.files.set(`n${i}.lst`, serializeSlideList([{ name: i + 1 === links ? 'join.lst' : `n${i + 1}.lst` }]));
    p.files.set('loop.lst', new TextEncoder().encode('abcdleaf.gif\r\njoin.lst\r\n'));
    p.files.set('join.lst', serializeSlideList([{ name: 'loop.lst.bkd' }]));
    p.files.set('leaf.gif', new Uint8Array());
    const get = vi.spyOn(p.files, 'get');
    try {
      expect(sceneSlotCounts(p, ['leaf.gif']).get('leaf.gif')).toBe(slots);
      for (const file of ['intro.lst', 'other.lst', 'join.lst', ...Array.from({ length: links }, (_, i) => `n${i}.lst`)]) {
        expect(get.mock.calls.filter(([name]) => name === file)).toHaveLength(1);
      }
      expect(get.mock.calls.filter(([name]) => name === 'loop.lst')).toHaveLength(1 + slots); // one parse per admitted loader
    } finally {
      get.mockRestore();
    }
    expect(sceneUses(p, 'leaf.gif').map((use) => use.scene)).toEqual(slots ? [0] : []);
  });

  it('visits nested lists once per slot even with mutual cycles and converging paths', () => {
    const p = indirectProject();
    p.game().scenes[1].files[0] = '';
    p.files.set('intro.lst', serializeSlideList([{ name: 'inner.lst' }, { name: 'view.bkd' }]));
    p.files.set('inner.lst', serializeSlideList([{ name: 'INTRO.LST' }, { name: 'view.bkd' }, { name: 'photo.gif' }]));
    expect(sceneUses(p, 'photo.gif')).toHaveLength(1);
    expect(sceneUses(p, 'intro.lst')).toHaveLength(1);
    expect(categorySceneCounter([p])(['inner.lst', 'view.bkd', 'photo.gif'])).toBe(1);
  });

  it('bounds nested lists to the playback depth limit without truncating a shorter path', () => {
    const p = indirectProject();
    p.game().scenes[0].files[0] = 'n0.lst';
    p.game().scenes[1].files[0] = '';
    for (let i = 0; i < 65; i++) p.files.set(`n${i}.lst`, serializeSlideList([{ name: i === 64 ? 'photo.gif' : `n${i + 1}.lst` }]));
    expect(sceneUses(p, 'n63.lst')).toHaveLength(1);
    expect(sceneUses(p, 'n64.lst')).toEqual([]);
    expect(sceneUses(p, 'photo.gif')).toEqual([]);
    p.files.set('n0.lst', serializeSlideList([{ name: 'n1.lst' }, { name: 'n64.lst' }]));
    expect(sceneUses(p, 'photo.gif')).toHaveLength(1);
  });

  it.each(['list', 'backdrop'] as const)('resolves CD aliases in a %s and prefers exact names when both exist', (kind) => {
    const p = indirectProject();
    p.game().scenes[1].files[0] = '';
    p.game().scenes[0].files[0] = kind === 'list' ? 'A-J.LST' : 'A-J.BKD';
    p.files.set('a_j.lst', serializeSlideList(kind === 'list' ? [{ name: 'a-j.gif' }, { name: 'A_J.GIF' }] : [{ name: 'a-j.bkd' }]));
    p.files.set('a_j.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'a-j.gif' }));
    p.files.set('a_j.gif', new Uint8Array());
    expect(sceneUses(p, 'a_j.gif')).toHaveLength(1);
    expect(sceneUses(p, 'a-j.gif')).toHaveLength(1);
    expect(categorySceneCounter([p])(['a_j.gif'])).toBe(1);

    p.files.set('a-j.gif', new Uint8Array());
    expect(sceneUses(p, 'a-j.gif')).toHaveLength(1);
    expect(sceneUses(p, 'a_j.gif')).toHaveLength(kind === 'list' ? 1 : 0);
    expect(categorySceneCounter([p])(['a_j.gif'])).toBe(kind === 'list' ? 1 : 0);
    expect(categorySceneCounter([p])(['a-j.gif'])).toBe(1);

    p.files.delete('a-j.gif');
    p.files.delete('a_j.gif');
    expect(sceneUses(p, 'a-j.gif')).toHaveLength(1);
    expect(sceneUses(p, 'a_j.gif')).toHaveLength(kind === 'list' ? 1 : 0);
    expect(categorySceneCounter([p])(['a-j.gif'])).toBe(1);
  });

  it('shares one parse for 60 Quick open rows across 48 scenes and refreshes on the next render', () => {
    const game = newGame('Shared list');
    for (let i = 0; i < 48; i++) {
      const scene = emptyScene(ADVTYPE);
      scene.files[9] = 'intro.lst';
      game.scenes.push(scene);
    }
    const files = new GameFiles([
      ['test.gam', serializeGame(game)],
      ['intro.lst', serializeSlideList(Array.from({ length: 2000 }, (_, i) => ({ name: `p${i}.gif` })))],
    ]);
    const p = new Project('t', 'Shared list', 'test.gam', files);
    const get = vi.spyOn(files, 'get');
    const listReads = () => get.mock.calls.filter(([file]) => file === 'intro.lst').length;
    const rows = Array.from({ length: 60 }, (_, i) => `p${1940 + i}.gif`);
    expect(sceneSlotCounts(p, rows)).toEqual(new Map(rows.map((file) => [file, 48])));
    expect(listReads()).toBe(1);

    get.mockClear();
    files.set('second.gam', files.get('test.gam')!.slice());
    const count = categorySceneCounter(assetGames(p));
    expect(count(['p1999.gif'])).toBe(96);
    expect(listReads()).toBe(1);

    files.set('intro.lst', serializeSlideList([{ name: 'next.gif' }]));
    const refreshed = sceneSlotCounts(p, ['p1999.gif', 'next.gif']);
    expect(refreshed.get('p1999.gif')).toBe(0);
    expect(refreshed.get('next.gif')).toBe(48);
    expect(categorySceneCounter(assetGames(p))(['next.gif'])).toBe(96);
    get.mockRestore();
  });

  it('keeps container expansions separate for independent projects with identical filenames', () => {
    const p = indirectProject();
    const other = indirectProject();
    other.files.set('intro.lst', serializeSlideList([{ name: 'other.gif' }]));
    other.files.set('view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'other.gif' }));
    const count = categorySceneCounter([p, other]);
    expect(count(['photo.gif'])).toBe(2);
    expect(count(['other.gif'])).toBe(2);
    expect(sceneUsageIndex(p)('other.gif')).toEqual([]);
  });
});

it('reads saved scene sources in order without reading actor paths', () => {
  const p = project();
  p.companion = emptyCompanion();
  const actor = { kind: 'actor', source: { chr: 'hero.chr', cbl: 'hero.cbl' }, path: [{ f: 9 }, { f: 2 }] };
  const tracks = [
    {
      items: [actor, { kind: 'text' }, { kind: 'actor', source: { type: 'mon', mon: 'foes.mon', mbl: 'foes.mbl' } }, { kind: 'block', bbl: 'land.bbl' }, actor],
    },
  ];
  const background = { kind: 'picture', file: 'sky.gif', start: 8 };
  for (const scene of [
    { background, tracks },
    { backgrounds: [background, { kind: 'map', start: 2, map: 'one.map' }, { kind: 'color', start: 0 }, { ...background, file: 'hidden.gif' }], tracks },
  ]) {
    const expected = sceneFiles(normalizeScene(scene), p);
    p.companion.files['intro.fli'] = { scene };
    const path = actor.path;
    Object.defineProperty(actor, 'path', {
      configurable: true,
      get() {
        throw new Error('lookup read actor.path');
      },
    });
    expect(embeddedFiles(p, 'intro.fli')).toEqual(expected);
    expect(fileUses(p, 'hero.chr')).toEqual([{ file: 'intro.fli', text: 'intro.fli Scene Maker source', count: 2 }]);
    Object.defineProperty(actor, 'path', { value: path, configurable: true });
  }
});

it('extracts saved filenames faster than normalizing a motion-heavy scene', () => {
  const p = project();
  const path = Array.from({ length: 200 }, (_, i) => ({ f: (i * 37) % 200, x: i, y: 0 }));
  const items = Array.from({ length: 100 }, () => ({ kind: 'actor', source: { chr: 'hero.chr', cbl: 'hero.cbl' }, path }));
  const scene = { tracks: [{ items }] };
  p.companion = emptyCompanion();
  p.companion.files['intro.fli'] = { scene };
  function medianTime(read: () => string[]): number {
    read();
    const samples = Array.from({ length: 7 }, () => {
      const start = performance.now();
      for (let i = 0; i < 3; i++) read();
      return performance.now() - start;
    });
    return samples.sort((a, b) => a - b)[3];
  }
  const baseline = medianTime(() => sceneFiles(normalizeScene(scene), p));
  expect(medianTime(() => embeddedFiles(p, 'intro.fli'))).toBeLessThan(baseline / 2);
});
