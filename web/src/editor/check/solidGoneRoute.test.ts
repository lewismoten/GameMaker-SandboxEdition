// Ordinary exploration must count a popped solid monster as a new place: Who Wins? scene 3's
// tunnel opens only once its pip and grump are gone, and the hero throws from where he stands.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { readDisk } from '@lewismoten/gamemaker-sandbox-tools/kit/gameSim';
import { explore } from './explore';
import { gameOf } from './playtest';
import { linksInto } from './sceneLinks';
import { startCharInfo } from './sim';
import { pathTo, replayPath } from './walk/replayPath';

const disk = fileURLToPath(new URL('../../../../games/who-wins/disk', import.meta.url));

it.skipIf(!existsSync(disk))(
  'finds and replays the route through Who Wins? scene 3 after its tunnel monsters pop',
  async () => {
    const files = new GameFiles(readDisk(disk));
    const game = gameOf(files);
    const scene = 3;
    const entry = { start: linksInto(game, scene)[0].to, ci: startCharInfo(), clock: 1 };
    const exitLink = game.scenes[scene].links[0];
    // Bound work by discovered places, so machine speed cannot change the result. Before a gone
    // solid monster counted, this search finished its whole graph without an exit.
    const ex = await explore(game, scene, files, entry, {
      maxNodes: 120,
      budgetMs: Infinity,
      now: () => 0,
      goal: [exitLink.from.y * 100 + exitLink.from.x],
      stopAt: (link) => link === 0,
    });
    const exit = ex.exits.find((e) => e.link === 0);
    expect(exit).toBeDefined();
    expect(exit!.toScene).toBe(1);
    const path = pathTo(ex, exit!.via);
    expect(path.some((v) => ex.moves[v.move].name.startsWith('use '))).toBe(true);
    const replay = await replayPath(game, files, scene, entry, ex.moves, path);
    expect(replay?.link).toBe(0);
    expect(replay?.ci.hitpts).toBe(exit!.hp);
    expect(replay?.ticks).toBe(exit!.tick);
  },
  60_000,
);
