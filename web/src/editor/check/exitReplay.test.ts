// The level check publishes only exits that replay exactly (verifyExits.ts). On Lucky Cat's
// Payback the ordinary search, with far monsters held still, once reported link 0 at full health
// along a path that real play never finishes; whole-game play then counted it as a way on.
// Stays slow: it explores a real scene on the built disk.
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { readDisk } from '@lewismoten/gamemaker-sandbox-tools/kit/gameSim';
import { gameOf, playtestScene } from './playtest';
import { replayPath } from './walk/replayPath';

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
