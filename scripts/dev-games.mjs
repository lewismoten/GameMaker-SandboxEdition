// npm run dev's game step: start serving at once. The refresh (scripts/build-games.mjs, minutes
// when any source changed, longer on a tree with no disks yet) runs in the background and the dev
// server picks the new disks up as they land: the catalog answers 202 while it rescans and the page
// retries (src/project/archiveWait.ts), so a game with no disk yet joins the list once it is built.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './game-build-inputs.mjs';
const games = join(root, 'games');
const script = join(root, 'scripts/build-games.mjs');
const heavy = join(root, 'scripts/heavy.mjs');
const missing = readdirSync(games).some(
  (id) =>
    existsSync(join(games, id, 'build.ts')) && !(existsSync(join(games, id, 'disk')) && readdirSync(join(games, id, 'disk')).some((n) => /\.gam$/i.test(n))),
);
if (missing) console.log('Some games have no disk yet: they join the catalog as the background build finishes them.');
const dir = join(root, 'node_modules/.cache');
const pidFile = join(dir, 'games-dev.pid');
const log = join(dir, 'games-dev.log');
mkdirSync(dir, { recursive: true });
let running = false;
try {
  process.kill(Number(readFileSync(pidFile, 'utf8')), 0);
  running = true;
} catch {
  /* none running */
}
if (running) console.log('Games are already refreshing in the background.');
else {
  const fd = openSync(log, 'w');
  const child = spawn(process.execPath, [heavy, process.execPath, script], {
    detached: true,
    env: { ...process.env, GM_BUILD_PROGRESS: '1' },
    stdio: ['ignore', fd, process.stderr.isTTY ? 'inherit' : fd],
  });
  writeFileSync(pidFile, String(child.pid));
  child.unref();
  console.log(`Refreshing game disks in the background (progress: ${log}).`);
}
