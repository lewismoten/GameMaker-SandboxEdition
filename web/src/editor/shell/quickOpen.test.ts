// The quick switcher's ranking and the recent files it remembers in the companion file.
import { describe, expect, it } from 'vitest';
import { GameFiles } from '../../project/files';
import { Project } from '../core/project';
import { newGame, emptyScene, serializeGame, ADVTYPE } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { quickHits, noteOpened, recentFiles } from './quickOpen';
import { serializeBackdrop, serializeSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { newSoundSet, serializeSoundSet } from '@lewismoten/gamemaker-sandbox-engine/formats/sound';
import { embeddedFiles, fileUses } from '../core/uses';
import { deleteMessage, replaceMessage } from './usedBy';

function project(): Project {
  const game = newGame('Test');
  const lvl = emptyScene(ADVTYPE);
  lvl.desc = 'Meadow';
  lvl.files[1] = 'one.map';
  game.scenes.push(lvl);
  const files = new GameFiles([
    ['test.gam', serializeGame(game)],
    ['one.map', new Uint8Array(1)],
    ['forest.bbl', new Uint8Array(1)],
    ['for.pal', new Uint8Array(1)],
  ]);
  return new Project('t', 'Test', 'test.gam', files);
}

describe('quick switcher', () => {
  it('ranks names that start with the query first, then words, then scenes', () => {
    const p = project();
    expect(
      quickHits(p, 'for')
        .map((x) => x.file)
        .sort(),
    ).toEqual(['for.pal', 'forest.bbl']);
    expect(quickHits(p, 'meadow')).toEqual([{ file: 'one.map', note: 'Used by Meadow' }]);
    expect(quickHits(p, 'palettes').map((x) => x.file)).toEqual(['for.pal']);
  });

  it('lists recent files first, kept in the companion only', () => {
    const p = project();
    const before = p.files.entries().map(([n, b]) => [n, b.slice()]);
    noteOpened(p, 'one.map');
    noteOpened(p, 'forest.bbl');
    expect(recentFiles(p)).toEqual(['forest.bbl', 'one.map']);
    expect(
      quickHits(p, '')
        .slice(0, 2)
        .map((x) => x.file),
    ).toEqual(['forest.bbl', 'one.map']);
    expect(p.files.entries()).toEqual(before);
  });

  it('warns before replacing or deleting a sample used only by a sound set', () => {
    const p = project();
    const set = newSoundSet();
    set.digital.splice(0, 3, 'PING', 'PING', ' SKIP');
    p.files.set('game.snd', serializeSoundSet(set));
    p.files.set('bad.snd', new Uint8Array());
    expect(embeddedFiles(p, 'GAME.SND')).toEqual(['PING.voc', 'PING.voc']);
    expect(fileUses(p, 'ping.voc')).toEqual([{ file: 'game.snd', text: 'sound set game.snd', count: 2 }]);
    expect(deleteMessage(p, 'ping.voc')).toContain('sound set game.snd');
    expect(replaceMessage(p, 'ping.voc', 'pong.voc')).toContain('sound set game.snd');
  });

  it('keeps slide shows and backdrops visible in both directions', () => {
    const p = project();
    p.files.set('intro.lst', serializeSlideList([{ name: 'intro.bkd' }, { name: 'photo.gif' }]));
    p.files.set('intro.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' }));
    expect(embeddedFiles(p, 'INTRO.LST')).toEqual(['intro.bkd', 'photo.gif']);
    expect(embeddedFiles(p, 'INTRO.BKD')).toEqual(['PHOTO.GIF']);
    expect(fileUses(p, 'photo.gif').map((u) => u.file)).toEqual(['intro.lst', 'intro.bkd']);
  });

  it('names animations that draw a shared GIF through a backdrop before either destructive action', () => {
    const p = project();
    p.files.set('view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' }));
    for (const clip of ['first.fli', 'second.fli']) {
      p.files.set(clip, new Uint8Array());
      p.setExtras(clip, 'scene', { background: { kind: 'picture', file: 'VIEW.BKD' } });
      expect(embeddedFiles(p, clip)).toEqual(['VIEW.BKD', 'PHOTO.GIF']);
    }
    for (const message of [deleteMessage(p, 'photo.gif'), replaceMessage(p, 'photo.gif', 'next.gif')]) {
      expect(message).toContain('backdrop view.bkd');
      expect(message).toContain('first.fli Scene Maker source');
      expect(message).toContain('second.fli Scene Maker source');
      expect(message).toContain('view.bkd is used in 2 places.');
    }
  });

  it('names an editor-only preview palette and ignores stale owners', () => {
    const p = project();
    p.setExtras('forest.bbl', 'showPalette', 'FOR.PAL');
    p.setExtras('missing.bbl', 'showPalette', 'for.pal');
    expect(fileUses(p, 'for.pal').map((u) => u.text)).toEqual(['forest.bbl editor preview']);
  });

  it('names an animation that keeps a file in its Scene Maker scene', () => {
    const p = project();
    p.files.set('intro.fli', new Uint8Array(1));
    p.files.set('sky.gif', new Uint8Array(1));
    p.files.set('hero.chr', new Uint8Array(1));
    p.files.set('hero.cbl', new Uint8Array(1));
    // as an older editor stored it: one background, no ids, an upper-case name
    p.setExtras('intro.fli', 'scene', {
      background: { kind: 'picture', file: 'SKY.GIF' },
      tracks: [
        {
          items: [
            { kind: 'actor', source: { type: 'chr', chr: 'hero.chr', cbl: 'hero.cbl', seq: -1 } },
            { kind: 'block', bbl: 'forest.bbl', block: 3 },
            { kind: 'block', bbl: 'forest.bbl', block: 4 },
          ],
        },
      ],
    });
    p.setExtras('gone.fli', 'scene', { background: { kind: 'picture', file: 'sky.gif' } });
    expect(fileUses(p, 'sky.gif')).toEqual([{ file: 'intro.fli', text: 'intro.fli Scene Maker source', count: 1 }]);
    expect(fileUses(p, 'forest.bbl')).toEqual([{ file: 'intro.fli', text: 'intro.fli Scene Maker source', count: 2 }]);
    expect(fileUses(p, 'hero.cbl').map((u) => u.file)).toEqual(['intro.fli']);
    expect(embeddedFiles(p, 'INTRO.FLI')).toEqual(['SKY.GIF', 'hero.chr', 'hero.cbl', 'forest.bbl', 'forest.bbl']);
    expect(deleteMessage(p, 'sky.gif')).toContain('intro.fli Scene Maker source');
    expect(replaceMessage(p, 'sky.gif', 'sea.gif')).toContain('intro.fli Scene Maker source');
  });

  it('warns for solid backgrounds using a named palette or the game palette', () => {
    const files = new GameFiles([
      ['test.gam', serializeGame(newGame('Test'))],
      ['night.pal', new Uint8Array(768).fill(13)],
    ]);
    const p = new Project('t', 'Test', 'test.gam', files);
    for (const [file, palette] of [
      ['title.fli', ''],
      ['credits.fli', 'NIGHT.PAL'],
    ]) {
      files.set(file, new Uint8Array(1));
      p.setExtras(file, 'scene', { frames: 1, backgrounds: [{ start: 0, kind: 'color', palette, color: 1 }] });
    }
    expect(fileUses(p, 'night.pal').map((use) => use.file)).toEqual(['title.fli', 'credits.fli']);
    for (const message of [deleteMessage(p, 'night.pal'), replaceMessage(p, 'night.pal', 'new.pal')]) {
      expect(message).toContain('title.fli Scene Maker source');
      expect(message).toContain('credits.fli Scene Maker source');
    }
  });

  it('warns for a solid background whose named palette is missing, since it draws with the game palette', () => {
    const files = new GameFiles([
      ['test.gam', serializeGame(newGame('Test'))],
      ['night.pal', new Uint8Array(768).fill(13)],
      ['intro.fli', new Uint8Array(1)],
    ]);
    const p = new Project('t', 'Test', 'test.gam', files);
    p.setExtras('intro.fli', 'scene', { frames: 1, backgrounds: [{ start: 0, kind: 'color', palette: 'missing.pal', color: 1 }] });
    expect(embeddedFiles(p, 'intro.fli')).toEqual(['missing.pal', 'night.pal']);
    expect(fileUses(p, 'night.pal')).toEqual([{ file: 'intro.fli', text: 'intro.fli Scene Maker source', count: 1 }]);
    expect(fileUses(p, 'missing.pal').map((use) => use.file)).toEqual(['intro.fli']);
    expect(deleteMessage(p, 'night.pal')).toBe('Delete night.pal? It is still used by: intro.fli Scene Maker source.');
    expect(replaceMessage(p, 'night.pal', 'new.pal')).toContain('Used by: intro.fli Scene Maker source.');
  });

  it('names what uses a file before deleting it', () => {
    const p = project();
    expect(deleteMessage(p, 'one.map')).toMatch(/still used by: Meadow · map/);
    expect(deleteMessage(p, 'forest.bbl')).toMatch(/No known references/);
  });

  it("says the game's high-score table is what a .his file holds", () => {
    const p = project();
    p.files.set('test.his', new Uint8Array(340));
    p.files.set('other.his', new Uint8Array(340));
    expect(deleteMessage(p, 'TEST.HIS')).toBe("Delete TEST.HIS? It holds this game's high scores; without it, the game starts an empty Top Ten.");
    expect(deleteMessage(p, 'other.his')).toMatch(/No known references/);
  });

  it('says a file used by several scenes is shared, and stays quiet for one use', () => {
    const p = project();
    expect(deleteMessage(p, 'one.map')).not.toContain('shared');
    expect(replaceMessage(p, 'one.map', 'two.map')).not.toContain('shared');
    const game = p.game();
    const second = emptyScene(ADVTYPE);
    second.desc = 'Forest';
    second.files[1] = 'one.map';
    game.scenes.push(second);
    p.files.set('test.gam', serializeGame(game));
    const p2 = new Project('t', 'Test', 'test.gam', p.files);
    expect(deleteMessage(p2, 'one.map')).toContain('It is shared: it goes missing in all 2 places.');
    expect(replaceMessage(p2, 'one.map', 'two.map')).toContain('It is shared: it changes in all 2 places.');
  });

  it('lists both picture slots in one scene and counts the same scene number in a second game separately', () => {
    const p = project();
    const game = p.game();
    game.scenes[0].files[0] = 'TITLE.GIF';
    game.scenes[0].files[2] = 'title.gif';
    p.saveGame(game);
    for (const message of [deleteMessage(p, 'title.gif'), replaceMessage(p, 'title.gif', 'next.gif')]) {
      expect(message).toContain('title graphic');
      expect(message).toContain('menu graphic');
      expect(message).not.toContain('shared');
    }
    p.files.set('second.gam', serializeGame(game));
    for (const message of [deleteMessage(p, 'title.gif'), replaceMessage(p, 'title.gif', 'next.gif')]) {
      expect(message).toContain('in all 2 places');
    }
  });

  it('lists an animation and its backdrop as one route to the picture', () => {
    const p = project();
    p.files.set('view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' }));
    p.files.set('first.fli', new Uint8Array());
    p.setExtras('first.fli', 'scene', { background: { kind: 'picture', file: 'VIEW.BKD' } });
    for (const message of [deleteMessage(p, 'photo.gif'), replaceMessage(p, 'photo.gif', 'next.gif')]) {
      expect(message).toContain('backdrop view.bkd');
      expect(message).toContain('first.fli Scene Maker source');
      expect(message).not.toContain('shared');
    }
  });

  it('lists a level palette and its editor preview without counting the preview as a second owner', () => {
    const p = project();
    const game = p.game();
    game.scenes[2].files[0] = 'FOR.PAL';
    p.saveGame(game);
    p.setExtras('forest.bbl', 'showPalette', 'for.pal');
    for (const message of [deleteMessage(p, 'for.pal'), replaceMessage(p, 'for.pal', 'new.pal')]) {
      expect(message).toContain('Meadow · palette');
      expect(message).toContain('forest.bbl editor preview');
      expect(message).not.toContain('shared');
    }
  });

  const sounds = newSoundSet();
  sounds.digital[0] = 'PING';
  it.each([
    ['backdrop and slide show', 'photo.gif', ['view.bkd', 'intro.lst'], [0, 1, 2, 3], [4], 5],
    ['direct scene and backdrop', 'photo.gif', ['photo.gif', 'view.bkd'], [0], [1, 2, 3, 4], 5],
    ['two sound sets', 'ping.voc', ['first.snd', 'second.snd'], [0, 1, 2], [3, 4, 5], 6],
    ['overlapping backdrops', 'photo.gif', ['view.bkd', 'other.bkd'], [0, 1, 2, 3], [2, 3, 4], 5],
    ['overlapping direct scene and backdrop', 'photo.gif', ['photo.gif', 'view.bkd'], [0], [0, 1, 2, 3], 4],
    ['overlapping backdrop and slide show', 'photo.gif', ['view.bkd', 'intro.lst'], [0, 1, 2, 3], [0], 4],
  ] as const)('counts the union of scenes for %s', (_label, asset, containers, firstScenes, secondScenes, count) => {
    const p = project();
    for (const container of containers) {
      if (container.endsWith('.bkd')) p.files.set(container, serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' }));
      if (container.endsWith('.lst')) p.files.set(container, serializeSlideList([{ name: 'PHOTO.GIF' }]));
      if (container.endsWith('.snd')) p.files.set(container, serializeSoundSet(sounds));
    }
    const game = newGame('Test');
    for (let i = 0; i < 6; i++) {
      const scene = emptyScene(ADVTYPE);
      const routes = [
        [containers[0], firstScenes],
        [containers[1], secondScenes],
      ] as const;
      for (const [index, [route, scenes]] of routes.entries()) {
        if (!new Set<number>(scenes).has(i)) continue;
        const slot = route.endsWith('.snd') ? 7 : 9 + index;
        scene.files[slot] = route;
      }
      game.scenes.push(scene);
    }
    p.saveGame(game);
    expect(deleteMessage(p, asset)).toContain(`It is shared: it goes missing in all ${count} places.`);
    expect(replaceMessage(p, asset, `copy.${asset.split('.')[1]}`)).toContain(`It is shared: it changes in all ${count} places.`);
  });

  it.each([
    ['view.bkd', 'photo.gif', 9, serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' })],
    ['intro.lst', 'slide.gif', 9, serializeSlideList([{ name: 'SLIDE.GIF' }])],
    ['game.snd', 'ping.voc', 7, serializeSoundSet(sounds)],
  ] as const)('reports the four scenes using %s when confirming a change to %s', (container, asset, slot, bytes) => {
    const p = project();
    p.files.set(container, bytes);
    const game = p.game();
    for (let i = 0; i < 4; i++) {
      const level = emptyScene(ADVTYPE);
      level.files[slot] = container;
      if (slot === 9) level.files[10] = container;
      game.scenes.push(level);
    }
    p.saveGame(game);
    for (const message of [deleteMessage(p, asset), replaceMessage(p, asset, `copy.${asset.split('.')[1]}`)]) {
      expect(message).toContain(`${container} is used in 4 places.`);
    }
  });

  it.each([false, true])('unions direct backdrop scenes with its slide show scenes (overlap: %s)', (overlap) => {
    const p = project();
    p.files.set('view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' }));
    p.files.set('intro.lst', serializeSlideList([{ name: 'VIEW.BKD' }]));
    const game = newGame('Test');
    for (let i = 0; i < 5; i++) {
      const scene = emptyScene(ADVTYPE);
      if (i === 0) scene.files[9] = 'view.bkd';
      if (i > 0 || overlap) scene.files[10] = 'intro.lst';
      game.scenes.push(scene);
    }
    p.saveGame(game);
    for (const message of [deleteMessage(p, 'photo.gif'), replaceMessage(p, 'photo.gif', 'next.gif')]) {
      expect(message).toContain('view.bkd is used in 5 places.');
    }
    expect(deleteMessage(p, 'view.bkd')).toContain('It is shared: it goes missing in all 5 places.');
    expect(replaceMessage(p, 'view.bkd', 'next.bkd')).toContain('It is shared: it changes in all 5 places.');
  });

  it.each([false, true])('follows nested slide shows to scenes and stops at loops (loop: %s)', (loop) => {
    const p = project();
    p.files.set('view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' }));
    p.files.set('inner.lst', serializeSlideList([{ name: 'VIEW.BKD' }, ...(loop ? [{ name: 'OUTER.LST' }] : [])]));
    p.files.set('outer.lst', serializeSlideList([{ name: 'INNER.LST' }]));
    const game = newGame('Test');
    for (let i = 0; i < 5; i++) {
      const scene = emptyScene(ADVTYPE);
      if (i === 0) scene.files[9] = 'view.bkd';
      else scene.files[9] = scene.files[10] = 'outer.lst';
      game.scenes.push(scene);
    }
    p.saveGame(game);
    for (const message of [deleteMessage(p, 'photo.gif'), replaceMessage(p, 'photo.gif', 'next.gif')]) {
      expect(message).toContain('view.bkd is used in 5 places.');
    }
    expect(deleteMessage(p, 'view.bkd')).toContain('It is shared: it goes missing in all 5 places.');
    expect(replaceMessage(p, 'view.bkd', 'next.bkd')).toContain('It is shared: it changes in all 5 places.');
    for (const message of [deleteMessage(p, 'inner.lst'), replaceMessage(p, 'inner.lst', 'next.lst')]) {
      expect(message).toContain('outer.lst is used in 4 places.');
    }
  });

  it.each([false, true])('counts scenes showing an animation source through nested slide shows (direct use: %s)', (direct) => {
    const p = project();
    p.files.set('intro.fli', new Uint8Array());
    p.setExtras('intro.fli', 'scene', { background: { kind: 'picture', file: 'PHOTO.GIF' } });
    p.files.set('inner.lst', serializeSlideList([{ name: 'INTRO.FLI' }]));
    p.files.set('outer.lst', serializeSlideList([{ name: 'INNER.LST' }]));
    const game = newGame('Test');
    for (let i = 0; i < 5; i++) {
      const scene = emptyScene(ADVTYPE);
      scene.files[9] = 'outer.lst';
      if (direct && i === 0) scene.files[10] = 'photo.gif';
      game.scenes.push(scene);
    }
    p.saveGame(game);
    expect(deleteMessage(p, 'photo.gif')).toContain(direct ? 'It is shared: it goes missing in all 5 places.' : 'intro.fli is used in 5 places.');
    expect(replaceMessage(p, 'photo.gif', 'next.gif')).toContain(direct ? 'It is shared: it changes in all 5 places.' : 'intro.fli is used in 5 places.');
  });

  it.each([0, 4])('keeps an unused backdrop as a place alongside %s scenes using another backdrop', (count) => {
    const p = project();
    for (const file of ['view.bkd', 'unused.bkd']) p.files.set(file, serializeBackdrop({ x: 0, y: 0, gif: 'PHOTO.GIF' }));
    const game = newGame('Test');
    for (let i = 0; i < count; i++) {
      const scene = emptyScene(ADVTYPE);
      scene.files[9] = 'view.bkd';
      game.scenes.push(scene);
    }
    p.saveGame(game);
    const places = count ? count + 1 : 2;
    expect(deleteMessage(p, 'photo.gif')).toContain(`It is shared: it goes missing in all ${places} places.`);
    expect(replaceMessage(p, 'photo.gif', 'next.gif')).toContain(`It is shared: it changes in all ${places} places.`);
  });
});
