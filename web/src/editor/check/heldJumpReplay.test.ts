// Ordinary exploration must find and replay Lightning's middle-hold jump route (Q1642).
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { readDisk } from '@lewismoten/gamemaker-sandbox-tools/kit/gameSim';
import { explore } from './explore';
import { gameOf } from './playtest';
import { linksInto } from './sceneLinks';
import { startCharInfo } from './sim';
import { pathTo, replayPath } from './walk/replayPath';

it('finds and replays the held-jump route through Lightning scene 3 within a fixed search bound', async () => {
  const files = new GameFiles(readDisk(fileURLToPath(new URL('../../../../games/lightning/disk', import.meta.url))));
  const game = gameOf(files);
  const scene = 3;
  const entry = { start: linksInto(game, scene)[0].to, ci: startCharInfo(), clock: 1 };
  const exitLink = game.scenes[scene].links[0];
  // Ordinary mode used to omit the 12-tick hold; planning mode already offered it.
  // Bound work by discovered places, so machine speed cannot change the result.
  const ex = await explore(game, scene, files, entry, {
    maxNodes: 64,
    budgetMs: Infinity,
    now: () => 0,
    steerAirborne: false,
    goal: [exitLink.from.y * 100 + exitLink.from.x],
    stopAt: (link) => link === 0,
  });
  const exit = ex.exits.find((e) => e.link === 0);
  expect(exit).toBeDefined();
  expect(exit!.toScene).toBe(1);
  const path = pathTo(ex, exit!.via);
  expect(path.some((v) => ex.moves[v.move].steps[0].max === 12 && ex.moves[v.move].steps[0].keys.includes(57))).toBe(true);
  const replay = await replayPath(game, files, scene, entry, ex.moves, path);
  expect(replay?.link).toBe(0);
  expect(replay?.ci.hitpts).toBe(exit!.hp);
  expect(replay?.ci.hitpts).toBe(100);
  expect(replay?.ticks).toBe(exit!.tick);
}, 60_000);
