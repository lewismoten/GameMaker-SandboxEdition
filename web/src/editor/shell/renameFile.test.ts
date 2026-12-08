// Check what happens to the file and its scene reference when a rename is accepted or canceled.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { GameFiles } from '../../project/files';
import { Project } from '../core/project';
import { newGame, parseGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { serializeBackdrop, serializeSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { encodeGif } from '@lewismoten/gamemaker-sandbox-engine/formats/gif';
import { defaultPalette } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import { Machine } from '@lewismoten/gamemaker-sandbox-engine/engine/machine';
import { showGraphic } from '@lewismoten/gamemaker-sandbox-engine/engine/showGraphic';
import { headlessCanvas } from '../../walkthrough/runtime';
import { embeddedFiles, fileUses, sceneUses } from '../core/uses';
import { renameFile } from './renameFile';
import { deleteMessage, renameMessage } from './usedBy';

function project() {
  const game = newGame();
  game.scenes[0].files[0] = 'pic.gif';
  const list = new TextEncoder().encode('pic.gif 3\r\n');
  return new Project(
    'test',
    'Rename',
    'main.gam',
    new GameFiles([
      ['main.gam', serializeGame(game)],
      ['pic.gif', new Uint8Array([1])],
      ['show.lst', list],
    ]),
  );
}

describe('renameFile', () => {
  it.each(['backdrop', 'list'] as const)('keeps the picture and replay intact after declining a rename through an aliased %s', async (kind) => {
    const game = newGame();
    game.scenes[0].files[0] = 'show.lst';
    const owner = kind === 'backdrop' ? 'view.dat' : 'list.dat';
    const reference = `${owner}.${kind === 'backdrop' ? 'bkd' : 'lst'}`;
    const picture = encodeGif({ width: 1, height: 1, pixels: Uint8Array.of(1), palette: defaultPalette() });
    const files = new GameFiles([
      ['main.gam', serializeGame(game)],
      ['show.lst', serializeSlideList([{ name: reference, pause: 0 }])],
      [owner, kind === 'backdrop' ? serializeBackdrop({ x: 0, y: 0, gif: 'photo.gif' }) : serializeSlideList([{ name: 'photo.gif', pause: 0 }])],
      ['photo.gif', picture],
    ]);
    const p = new Project('test', 'Alias rename', 'main.gam', files);
    const machine = new Machine(headlessCanvas(), files, undefined, { frames: 'manual', input: false });
    // Exercise the real graphic loader and GIF drawing without waiting for fade frames.
    vi.spyOn(machine, 'fadeTo').mockResolvedValue(undefined);
    const replay = async () => {
      machine.screen.clear();
      await expect(showGraphic(machine, game.scenes[0].files[0], { gamePalette: defaultPalette() })).resolves.toBe(true);
      return machine.screen.pixels[0];
    };
    try {
      expect(await replay()).toBe(1);
      const before = files.entries().map(([name, bytes]) => [name, bytes.slice()]);
      const confirm = vi.fn().mockResolvedValue(false);
      const renamed = await renameFile(p, 'photo.gif', 'new.gif', confirm);
      const pixel = await replay();
      expect({ renamed, confirmations: confirm.mock.calls.length, oldName: files.has('photo.gif'), newName: files.has('new.gif'), pixel }).toEqual({
        renamed: false,
        confirmations: 1,
        oldName: true,
        newName: false,
        pixel: 1,
      });
      expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(`will not find it: ${kind === 'backdrop' ? 'backdrop' : 'slide show'} ${owner}`));
      expect(files.entries()).toEqual(before);
      expect(fileUses(p, 'photo.gif')).toEqual([{ file: owner, text: `${kind === 'backdrop' ? 'backdrop' : 'slide show'} ${owner}`, count: 1 }]);
      expect(deleteMessage(p, 'photo.gif')).toContain(`still used by: ${kind === 'backdrop' ? 'backdrop' : 'slide show'} ${owner}`);
    } finally {
      machine.destroy();
    }
  });

  function parsec() {
    const dir = join(__dirname, '../../../../cd/sharware/parsec3d');
    const files = new GameFiles(readdirSync(dir).map((name) => [name, readFileSync(join(dir, name))]));
    return new Project('test', 'Parsec', 'parsec3d.gam', files);
  }

  it('warns before breaking the bundled Parsec ending backdrop and honors cancellation', async () => {
    const p = parsec();
    const picture = 'parsec_w.gif';
    const backdrop = 'parsec_w.bkd';
    const [reference] = embeddedFiles(p, backdrop);
    expect(reference).toBe('PARSEC-W.gif');
    expect(sceneUses(p, picture).map((use) => use.text)).toEqual(['Game Won · game won graphic via parsec_w.bkd']);
    expect(fileUses(p, picture)).toEqual([{ file: backdrop, text: 'backdrop parsec_w.bkd', count: 1 }]);
    expect(deleteMessage(p, picture)).toContain('still used by: backdrop parsec_w.bkd');
    const confirm = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await renameFile(p, picture, 'ending.gif', confirm)).toBe(false);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('will not find it: backdrop parsec_w.bkd'));
    expect(p.files.resolve(reference)).toBe(picture);
    expect(p.files.has('ending.gif')).toBe(false);
    expect(await renameFile(p, picture, 'ending.gif', confirm)).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(embeddedFiles(p, backdrop)).toEqual([reference]);
    expect(p.files.resolve(reference)).toBeUndefined();
  });

  it.each(['parsec_w.bkd', 'PARSEC-W.BKD'])('moves the bundled backdrop and updates the ending scene when renaming %s', async (name) => {
    const p = parsec();
    const backdrop = p.files.get('parsec_w.bkd');
    expect(p.usesOf('parsec_w.bkd')).toEqual([{ scene: 1, slot: 0 }]);
    expect(deleteMessage(p, 'parsec_w.bkd')).toContain('still used by: Game Won · game won graphic');
    const confirm = vi.fn().mockResolvedValue(false);
    expect(await renameFile(p, name, 'ending.bkd', confirm)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(p.files.has('parsec_w.bkd')).toBe(false);
    const slot = parseGame(p.files.get(p.gam)!).scenes[1].files[0];
    expect(slot).toBe('ending.bkd');
    expect(p.files.get(slot)).toBe(backdrop);
    expect(sceneUses(p, 'parsec_w.gif').map((use) => use.text)).toEqual(['Game Won · game won graphic via ending.bkd']);
  });

  it('keeps exact scene and backdrop references distinct when both filename spellings exist', async () => {
    const game = newGame();
    game.scenes[0].files[0] = 'A-J.GIF';
    game.scenes[1].files[0] = 'A_J.GIF';
    const files = new GameFiles([
      ['main.gam', serializeGame(game)],
      ['view.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'A-J.GIF' })],
      ['a-j.gif', Uint8Array.of(1)],
      ['a_j.gif', Uint8Array.of(2)],
    ]);
    const p = new Project('test', 'Both spellings', 'main.gam', files);
    expect(deleteMessage(p, 'a_j.gif')).toBe('Delete a_j.gif? It is still used by: Game Won · game won graphic.');
    expect(renameMessage(p, 'a_j.gif', 'other.gif')).toBe('');
    expect(deleteMessage(p, 'a-j.gif')).toContain('backdrop view.bkd');
    const confirm = vi.fn().mockResolvedValue(true);
    expect(await renameFile(p, 'a-j.gif', 'ending.gif', confirm)).toBe(true);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('will not find it: backdrop view.bkd'));
    const scenes = parseGame(files.get(p.gam)!).scenes;
    expect(scenes.map((s) => s.files[0])).toEqual(['ending.gif', 'A_J.GIF']);
    expect(files.get(scenes[0].files[0])).toEqual(Uint8Array.of(1));
    expect(files.get(scenes[1].files[0])).toEqual(Uint8Array.of(2));
  });

  it('leaves everything untouched when the confirmation is declined', async () => {
    const p = project();
    const before = p.game().scenes[0].files[0];
    let asked = '';
    const done = await renameFile(p, 'pic.gif', 'art.gif', async (message) => ((asked = message), false));
    expect(done).toBe(false);
    expect(asked).toContain('show.lst');
    expect(p.files.has('pic.gif')).toBe(true);
    expect(p.files.has('art.gif')).toBe(false);
    expect(p.game().scenes[0].files[0]).toBe(before);
  });
  it('moves the file and its scene slot once confirmed', async () => {
    const p = project();
    expect(await renameFile(p, 'pic.gif', 'art.gif', async () => true)).toBe(true);
    expect(p.files.has('pic.gif')).toBe(false);
    expect(p.files.has('art.gif')).toBe(true);
    expect(p.game().scenes[0].files[0]).toBe('art.gif');
  });
});
