// Exercise Delete scene and game Undo against the files actually saved in IndexedDB.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../../test/editorBrowser';

it('names the retained map and restores the deleted scene with its map and incoming link', async () => {
  const fixture = await editorBrowser();
  const { page } = fixture;
  try {
    await page.evaluate(`(async () => {
      const { Project } = await import('/src/editor/core/project.ts');
      const { GameFiles } = await import('/src/project/files.ts');
      const { loadRecord } = await import('/src/project/storage.ts');
      const { ADVTYPE, NOSCENE, emptyScene, newGame, parseGame, serializeGame } = await import('/packages/engine/src/formats/game.ts');
      const { newMap, serializeMap } = await import('/packages/engine/src/formats/map.ts');
      const { loadEditor } = await import('/src/editor/editors/registry.ts');
      const game = newGame('Scene deletion');
      const files = new GameFiles();
      for (const [desc, name] of [['Hall', 'hall.map'], ['Side room', 'side-rm.map']]) {
        const room = emptyScene(ADVTYPE);
        room.desc = desc;
        room.files[1] = name;
        game.scenes.push(room);
      }
      game.scenes[2].links[0].toScene = 3;
      const sideMap = newMap();
      sideMap.blocks[41] = 7;
      const bytes = serializeMap(sideMap);
      files.set('side_rm.map', bytes);
      files.set('hall.map', serializeMap(newMap()));
      files.set('rooms.gam', serializeGame(game));
      const project = new Project('rooms', 'Rooms', 'rooms.gam', files);
      window.savedScene = async () => {
        await project.saveNow();
        const record = await loadRecord(project.id);
        const { scenes } = parseGame(record.files['rooms.gam']);
        const saved = record.files['side_rm.map'];
        return {
          sceneMap: scenes[3].gametype === NOSCENE ? null : scenes[3].files[1],
          linked: scenes[2].links[0].toScene === 3,
          mapIntact: saved?.length === bytes.length && saved.every((v, i) => v === bytes[i]),
        };
      };
      history.replaceState(null, '', '#/p/rooms/rooms.gam?scene=3');
      (await loadEditor('gam'))(document.querySelector('#host'), project, project.gam);
    })()`);
    await page.getByRole('button', { name: 'Delete scene', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete scene' });
    const message = await dialog.locator('p').innerText();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    const saved = () => page.evaluate('window.savedScene()');
    const deleted = { sceneMap: null, linked: false, mapIntact: true };
    expect(await saved()).toEqual(deleted);
    await page.keyboard.press('Control+z');
    expect(await saved()).toEqual({ sceneMap: 'side-rm.map', linked: true, mapIntact: true });
    await page.keyboard.press('Control+y');
    expect(await saved()).toEqual(deleted);
    expect(message).toContain('Its map, SIDE_RM.MAP, will stay in your project');
    expect(message).toContain('Undo can restore the scene.');
  } finally {
    await fixture.close();
  }
}, 30_000);
