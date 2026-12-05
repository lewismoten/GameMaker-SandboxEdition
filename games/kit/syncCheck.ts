// Checks that the files made from the games are current, without writing them: the Level Maps'
// hidden blocks (web/src/manual/printables/levelSecrets/<id>.json, web/scripts/levelSecrets.ts), the
// disks their seen areas were scanned from (levelViews/<id>.json, web/scripts/levelViews.ts) and
// each box's play hours (about.json box.hours, kit/playtime.ts). Names only the games given.
//
//   cd web && npx vite-node ../games/kit/syncCheck.ts <id>...
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claimedHours, playMinutes, type Timeline } from '../../web/src/desk/boxes/playtime';
import { scanLevelSecrets } from '../../web/scripts/levelSecretsScan';
import { readMetadata } from '../../web/scripts/levelMetadataFiles';
import { levelViewsHash } from '../../web/scripts/levelViewsScan';

const gamesDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const ids = process.argv.slice(2);
const problems: string[] = [];

const secretsPath = join(gamesDir, '../web/src/manual/printables/levelSecrets');
const fresh = scanLevelSecrets(gamesDir);
const saved = readMetadata<unknown>(secretsPath);
const keys = new Set([...Object.keys(fresh), ...Object.keys(saved)]);
// A game can be unbuilt even before its first saved entry. A saved entry whose game folder is gone is still stale.
const unbuilt = (k: string) => existsSync(join(gamesDir, k, 'about.json')) && !existsSync(join(gamesDir, k, 'disk'));
const missingDisks = new Set(readdirSync(gamesDir).filter(unbuilt));
const notBuilt = [...missingDisks].filter((k) => ids.includes(k));
const skipped = missingDisks.size - notBuilt.length;
const stale = [...keys].filter((k) => !missingDisks.has(k) && JSON.stringify(fresh[k]) !== JSON.stringify(saved[k]));
for (const id of stale.filter((k) => ids.includes(k))) problems.push(`${id}: levelSecrets/<id>.json is out of date`);
if (stale.some((k) => !ids.includes(k))) problems.push('levelSecrets/<id>.json is out of date');

const views = readMetadata<{ hash: string }>(join(gamesDir, '../web/src/manual/printables/levelViews'));
const staleViews: string[] = [];
for (const id of ids)
  if (fresh[id] && views[id]?.hash !== levelViewsHash(gamesDir, id)) {
    problems.push(`${id}: levelViews/<id>.json is out of date`);
    staleViews.push(id);
  }

for (const id of ids) {
  if (missingDisks.has(id)) continue;
  const walkPath = join(gamesDir, id, 'walkthrough.json');
  const aboutPath = join(gamesDir, id, 'about.json');
  if (!existsSync(walkPath) || !existsSync(aboutPath)) continue;
  const about = JSON.parse(readFileSync(aboutPath, 'utf8')) as { box?: { hours?: number } };
  if (!about.box) continue;
  const hours = claimedHours(playMinutes((JSON.parse(readFileSync(walkPath, 'utf8')) as { timeline: Timeline }).timeline));
  if (about.box.hours !== hours) problems.push(`${id}: box says ${about.box.hours ?? '-'} hours; its walkthrough makes it ${hours}`);
}

for (const p of problems) console.log(p);
for (const id of notBuilt) console.log(`${id}: not built (npm run build:games -- --game ${id})`);
if (skipped) console.log(`levelSecrets: ${skipped} unbuilt ${skipped === 1 ? 'game' : 'games'} not compared (build them to check)`);
if (staleViews.length) console.log(`Rerun: npx vite-node scripts/levelViews.ts ${staleViews.join(' ')}`);
if (problems.length) {
  if (missingDisks.size) console.log('build every game first (npm run build:games)');
  else console.log('Rerun: npx vite-node scripts/levelSecrets.ts, then npx vite-node ../games/kit/playtime.ts');
}
const counts: string[] = [];
if (problems.length) counts.push(`${problems.length} out of date`);
if (notBuilt.length) counts.push(`${notBuilt.length} not built`);
console.log(`levelSecrets and box hours: ${counts.join(', ') || 'current'}`);
process.exit(counts.length ? 1 : 0);
