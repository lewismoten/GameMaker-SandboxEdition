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

// Bound each search by discovered places so a busy machine explores the same routes.
// Take the Wheel needs fewer places to reach its exit than the other two scenes.
it.skipIf(process.env.GM_STEADY_GAME_TESTS !== '1').each([
  ['take-the-wheel', 2, 'paced', 64],
  ['drop-down', 3, undefined, 128],
  ['stick-man-stars', 3, 'paced', 128],
] as const)(
  'finds and replays an unhurried route through %s scene %i',
  async (id, scene, steadySteering, maxNodes) => {
    const search = { maxNodes, budgetMs: Infinity, towardExits: true };
    const files = new GameFiles(readDisk(fileURLToPath(new URL(`../../../../games/${id}/disk`, import.meta.url))));
    const game = gameOf(files);
    const main = (await playtestScene(game, files, scene, search))!;
    expect(main.ex.exits.length).toBeGreaterThan(0);
    // Drop Down must use the four-hit route, without needing held steering to hop the crates.
    const steady = (await replayScene(game, files, main, {
      ...search,
      steadyTicks: 6,
      steadySteering,
    }))!;
    expect(steady.ex.exits.length).toBeGreaterThan(0);
    const exit = steady.ex.exits[0];
    expect(exit.link).toBe(0);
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
    expect(events.length).toBeGreaterThan(1);
    if (id === 'take-the-wheel') {
      // Require a jump with steering held, so an exit at the entry cannot pass this regression.
      const held = new Set<number>();
      expect(
        events.some(({ key }) => {
          if (key & 0x80) held.delete(key & 0x7f);
          else held.add(key);
          return held.has(0x4d) && held.has(0x39); // Right and Space
        }),
      ).toBe(true);
    }
    for (let i = 1; i < events.length; i++) expect(events[i].tick - events[i - 1].tick).toBeGreaterThanOrEqual(6);
    // Exercise the report's single-key-first / paced-steering fallback as well.
    const report = await runChecks(files, { ...search, scene, steadyMs: 300 });
    expect(report.canceled).toBe(false);
    expect(report.runs.find((r) => r.scene === scene)?.exits).toContainEqual(expect.objectContaining({ link: exit.link, toScene: exit.toScene }));
    expect(report.findings.filter((f) => f.check === 'steady')).toEqual([]);
  },
  120_000,
);
