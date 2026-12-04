// Level names cut at 19 letters, on the command line (levelNames.ts has the scan): one line per cut name, for every game or the ids given.
//   cd web && npx vite-node ../games/kit/levelNamesCli.ts [id ...]
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cutLevelNamesOfGame, describeCutLevelNames } from './levelNames';

const gamesDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const named = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const ids = named.length ? named : readdirSync(gamesDir).filter((id) => existsSync(join(gamesDir, id, 'disk')));
let levels = 0;
for (const id of ids.sort()) {
  try {
    const cuts = cutLevelNamesOfGame(id, gamesDir);
    levels += cuts.length;
    for (const line of describeCutLevelNames(cuts)) console.log(`${id}: ${line}`);
  } catch (e) {
    console.error(`${id}: not inspected (${(e as Error).message})`);
  }
}
console.log(
  `${levels} level${levels === 1 ? '' : 's'} with a cut name. A suggestion: a name of 19 characters or fewer reads whole; this finds the full title only where the game's text gives it.`,
);
