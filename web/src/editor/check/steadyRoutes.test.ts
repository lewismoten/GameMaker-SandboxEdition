// Local integration regressions on built game disks. Scene searches exceed 50 ms;
// opt in with GM_STEADY_GAME_TESTS=1 so CI does not spend its budget on whole-scene exploration.
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { getTouchBlocks } from '@lewismoten/gamemaker-sandbox-engine/engine/touch';
import { readDisk } from '@lewismoten/gamemaker-sandbox-tools/kit/gameSim';
import { gameOf, playtestScene, replayScene } from './playtest';
import { runChecks } from './report';
import { pathTo, replayPath } from './walk/replayPath';

it.skipIf(process.env.GM_STEADY_GAME_TESTS !== '1').each([
  ['take-the-wheel', 2, 'paced'],
  ['drop-down', 3, undefined],
  ['stick-man-stars', 3, 'paced'],
] as const)(
  'finds and replays an unhurried route through %s scene %i',
  async (id, scene, steadySteering) => {
    const files = new GameFiles(readDisk(fileURLToPath(new URL(`../../../../games/${id}/disk`, import.meta.url))));
    const game = gameOf(files);
    const main = (await playtestScene(game, files, scene, { budgetMs: 4000, towardExits: true }))!;
    expect(main.ex.exits.length).toBeGreaterThan(0);
    // Drop Down must use the four-hit route, without needing held steering to hop the crates.
    const steady = (await replayScene(game, files, main, {
      budgetMs: 4000,
      towardExits: true,
      steadyTicks: 6,
      steadySteering,
    }))!;
    expect(steady.ex.exits.length).toBeGreaterThan(0);
    const exit = steady.ex.exits[0];
    const path = pathTo(steady.ex, exit.via);
    if (id === 'drop-down') {
      expect(path.filter((v) => steady.ex.moves[v.move].name === 'use 28 steady')).toHaveLength(4);
    }
    const replay = await replayPath(game, files, scene, main.entry, steady.ex.moves, path);
    expect(replay?.link).toBe(exit.link);
    // The replay must reach Main Street's exit door beyond the fork.
    if (id === 'stick-man-stars') expect(getTouchBlocks(replay!.world).blks).toContainEqual([70, 42]);
    expect(replay?.ci.hitpts).toBe(exit.hp);
    expect(replay?.ci.hitpts).toBe(50);
    const events = replay!.events;
    for (let i = 1; i < events.length; i++) expect(events[i].tick - events[i - 1].tick).toBeGreaterThanOrEqual(6);
    // Exercise the report's single-key-first / paced-steering fallback as well.
    const report = await runChecks(files, { scene, budgetMs: 4000, towardExits: true, steadyMs: 300 });
    expect(report.canceled).toBe(false);
    expect(report.findings.filter((f) => f.check === 'steady')).toEqual([]);
  },
  30_000,
);
