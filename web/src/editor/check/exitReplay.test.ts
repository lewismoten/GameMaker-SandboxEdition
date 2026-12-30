// The level check publishes only exits that replay exactly (verifyExits.ts). On Lucky Cat's
// Payback the ordinary search, with far monsters held still, once reported link 0 at full health
// along a path that real play never finishes; whole-game play then counted it as a way on.
// Stays slow: it explores a real scene on the built disk.
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { readDisk } from '@lewismoten/gamemaker-sandbox-tools/kit/gameSim';
import { explore } from './explore';
import { gameOf, playtestScene } from './playtest';
import { linksInto } from './sceneLinks';
import { startCharInfo } from './sim';
import { verifyExits } from './verifyExits';
import { pathTo, replayPath } from './walk/replayPath';

it('reports a Payback exit whose saved path, link and hit points replay exactly', async () => {
  const files = new GameFiles(readDisk(fileURLToPath(new URL('../../../../games/lucky-cat/disk', import.meta.url))));
  const game = gameOf(files);
  // Bounded by places, not time, so a busy machine explores the same routes.
  const run = (await playtestScene(game, files, 16, { towardExits: true, maxNodes: 180, budgetMs: Infinity }))!;
  expect(run.name).toBe('Payback');
  const exit = run.ex.exits.find((e) => e.link === 0)!;
  expect(exit.path?.length).toBeGreaterThan(0);
  const replay = await replayPath(game, files, 16, run.entry, run.ex.moves, exit.path!);
  expect({ link: replay?.link, tick: replay?.ticks, hp: replay?.ci.hitpts }).toEqual({ link: exit.link, tick: exit.tick, hp: exit.hp });
  expect(run.ex.poorExits.find((e) => e.link === 0)?.hp).toBe(replay?.ci.hitpts);
}, 120_000);

it('recovers a replayable Lucky Cat exit found on the last tick of the ordinary search budget', async () => {
  const files = new GameFiles(readDisk(fileURLToPath(new URL('../../../../games/lucky-cat/disk', import.meta.url))));
  const game = gameOf(files);
  const scene = 14;
  const entry = { start: linksInto(game, scene)[0].to, ci: startCharInfo(), clock: 1 };
  const link = game.scenes[scene].links[0];
  const budgetMs = 10_000;
  let ms = 0;
  const search = {
    budgetMs,
    goal: [link.from.y * 100 + link.from.x],
    now: () => ms,
    onTick: () => (ms += 0.05),
  };
  // Make the ordinary search hit its deadline as soon as it finds the real scene's candidate.
  const found = await explore(game, scene, files, entry, {
    ...search,
    stopAt: () => {
      ms = budgetMs;
      return false;
    },
  });
  expect(found.ms).toBe(budgetMs);
  expect(found.complete).toBe(false);
  const candidate = found.exits[0];
  expect(candidate.link).toBe(0);
  const miss = await replayPath(game, files, scene, entry, found.moves, pathTo(found, candidate.via));
  expect(miss?.link).toBe(-1);

  const verified = (await verifyExits(game, files, scene, entry, found, search, budgetMs))!;
  expect(verified.exits.map((e) => e.link)).toEqual([0]);
  const exit = verified.exits[0];
  const replay = await replayPath(game, files, scene, entry, verified.moves, exit.path!);
  expect([replay?.link, replay?.ticks, replay?.ci.hitpts]).toEqual([exit.link, exit.tick, exit.hp]);
  expect(verified.poorExits).toMatchObject([{ link: exit.link, hp: exit.hp, path: exit.path }]);
  expect(verified.complete).toBe(false);
}, 120_000);
