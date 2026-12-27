// The Maelstrom's boulders could hold the pod while hurting it; the replacement storm must not.
import { expect, it } from 'vitest';
import { serializeMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { GameFiles } from '../../project/files';
import { buildGame } from '../../../../games/maximus/src/game';
import { SCENE } from '../../../../games/maximus/src/universe';
import { landings } from './checks/landings';
import { scenesOf } from './sceneData';

it('keeps the Maelstrom free of the boulder hurt-lock', async () => {
  const b = buildGame();
  const grid = b.scenes.find((s) => s.scene === SCENE.maelstrom)!.map;
  const files = new GameFiles(b.files);
  const findings = async () =>
    landings(
      scenesOf(b.game, files).find((s) => s.scene === SCENE.maelstrom)!,
      b.game,
      files,
    );
  expect((await findings()).filter((f) => f.check === 'hurt-lock')).toEqual([]);

  // Restore the original boulders to prove the probe catches the former bug.
  const boulder = b.monsters.space2.index.get('Boulder')!;
  for (const [x, y] of [
    [41, 57],
    [33, 31],
    [39, 30],
    [40, 55],
    [45, 40],
    [35, 71],
    [27, 23],
    [34, 20],
    [41, 72],
    [37, 57],
    [33, 24],
  ]) {
    const monster = grid.monsters.find((m) => m.x === x && m.y === y);
    if (!monster) throw new Error(`Missing Maelstrom monster at (${x}, ${y}) for the boulder negative control`);
    monster.mon = boulder;
  }
  b.files.set('mael.map', serializeMap(grid.toMap()));
  const oldFiles = new GameFiles(b.files);
  const oldScene = scenesOf(b.game, oldFiles).find((s) => s.scene === SCENE.maelstrom)!;
  expect((await landings(oldScene, b.game, oldFiles)).some((f) => f.check === 'hurt-lock' && f.where.monster?.n === boulder)).toBe(true);
}, 60_000);
