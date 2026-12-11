// Replay each built recording in its own process so even a blocked engine has a wall-clock deadline.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { bundleEntry } from './game-bundle.mjs';
import { root } from './game-build-inputs.mjs';

const games = join(root, 'games');
const catalog = readdirSync(games).filter((id) => existsSync(join(games, id, 'about.json')));
const selected = [...new Set(process.argv.slice(2))];
for (const id of selected) if (!catalog.includes(id)) throw new Error(`Unknown game: ${id}`);
const requested = selected.length ? selected : catalog;
const built = requested.filter((id) => existsSync(join(games, id, 'disk'))).sort();
const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;
console.log(`${count(built.length, 'built game')}, ${requested.length - built.length} unbuilt`);
const failures = [];
for (const id of selected) if (!built.includes(id)) failures.push(`${id}: missing disk`);
if (!built.length && !failures.length) failures.push('No built games to replay');

const entry = join(games, 'kit/replayAudit.ts');
const bundle = await bundleEntry('replay-audit', { file: entry });
const viteNode = join(root, 'node_modules/vite-node/vite-node.mjs');
const args = bundle ? [] : ['-c', join(root, 'scripts/game-build.config.mjs'), entry, '--'];
const attempted = { demo: 0, walkthrough: 0 };
for (const id of built) {
  for (const kind of ['demo', 'walkthrough']) {
    let scene;
    let outcome;
    const child = fork(bundle ?? viteNode, [...args, kind, id], {
      env: { ...process.env, GM_REPLAY_AUDIT_CHILD: '1' },
    });
    const deadline = setTimeout(() => child.kill('SIGKILL'), 120_000);
    child.on('message', (progress) => {
      if (typeof progress === 'number') scene = progress;
      else outcome = progress;
    });
    try {
      const [code, signal] = await once(child, 'close');
      if (code === 0 && outcome === 'skip') console.log(id, kind, 'SKIP (no recording)');
      else if (code !== 0 || outcome !== 'pass') {
        const reason = child.killed ? 'TIMEOUT after 120 s' : signal || (code === 0 ? 'ended without a result' : `exit ${code}`);
        failures.push(`${id} ${kind} (${scene === undefined ? 'before playback' : 'scene ' + scene}, ${reason})`);
        if (!code || scene === undefined) console.error(id, kind, 'FAIL', reason);
      }
    } catch (error) {
      console.error(id, kind, 'FAIL', error.message);
      failures.push(`${id} ${kind} (could not start)`);
    } finally {
      clearTimeout(deadline);
    }
    if (scene !== undefined) attempted[kind]++;
  }
}

console.log(`${count(attempted.demo, 'demo')} replayed, ${count(attempted.walkthrough, 'walkthrough')} replayed, ${count(failures.length, 'failure')}`);
for (const failure of failures) console.log('  FAIL', failure);
process.exitCode = failures.length ? 1 : 0;
