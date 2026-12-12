// Force overlapping real CLI writers; a FIFO keeps the first run from publishing its root index.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { newBlockSet, serializeBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { withOutputLock } from './dastOutput';

// The lock's 100 ms retry sleep becomes one event-loop turn here: the waits below poll for what the
// lock did (logged "Waiting", or finished), not for wall-clock time. The CLI test runs in child
// processes and keeps real timers.
vi.mock('node:timers/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:timers/promises')>()),
  setTimeout: () => new Promise<void>((resolve) => setImmediate(resolve)),
}));

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

interface Run {
  child: ChildProcess;
  output: string;
  closed: boolean;
  done: Promise<number | null>;
}

function scratchDir(): string {
  mkdirSync(join(repo, '.tmp'), { recursive: true });
  return mkdtempSync(join(repo, '.tmp/dast-serialize-'));
}

it.skipIf(process.platform === 'win32')(
  'serializes overlapping CLI renders through both indexes without leaving missing image references',
  async () => {
    const scratch = scratchDir();
    const games = join(scratch, 'games');
    const out = join(scratch, 'renders');
    const runs: Run[] = [];
    function start(args: string[]): Run {
      const child = spawn(process.execPath, args, { cwd: scratch, stdio: ['ignore', 'pipe', 'pipe'] });
      const run = { child, output: '', closed: false, done: Promise.resolve<number | null>(null) };
      child.stdout.on('data', (data: Buffer) => (run.output += data.toString()));
      child.stderr.on('data', (data: Buffer) => (run.output += data.toString()));
      run.done = new Promise<number | null>((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code) => {
          run.closed = true;
          resolve(code);
        });
      });
      runs.push(run);
      return run;
    }
    const cli = (ids: string[], extra: string[] = []) =>
      start([join(repo, 'node_modules/vite-node/vite-node.mjs'), join(games, 'kit/dast.ts'), '--', ...ids, '--out', out, ...extra]);
    try {
      mkdirSync(join(games, 'kit'), { recursive: true });
      mkdirSync(join(scratch, 'web/src/gfx'), { recursive: true });
      for (const file of ['dast.ts', 'dastOutput.ts']) copyFileSync(join(repo, 'games/kit', file), join(games, 'kit', file));
      copyFileSync(join(repo, 'web/src/gfx/levelPicture.ts'), join(scratch, 'web/src/gfx/levelPicture.ts'));
      for (const id of ['fixture', 'paused']) {
        const disk = join(games, id, 'disk');
        mkdirSync(disk, { recursive: true });
        writeFileSync(join(games, id, 'about.json'), '{}');
        const game = newGame();
        game.scenes[0].files[0] = 'test.pal';
        game.scenes[0].files[2] = 'test.bbl';
        writeFileSync(join(disk, 'test.gam'), serializeGame(game));
        const palette = new Uint8Array(768);
        palette.set([63, 63, 63], 3);
        writeFileSync(join(disk, 'test.pal'), palette);
        const blocks = newBlockSet('bbl');
        // The same search fixture as the heuristic tests: it produces a real candidate crop.
        const rows = ['#...#####', '#...#....', '#...#....', '#...#....', '#########', '....#...#', '....#...#', '....#...#', '#####...#'];
        rows.forEach((row, y) => [...row].forEach((c, x) => (blocks[0].pixels[(y + 2) * 20 + x + 2] = c === '#' ? 1 : 0)));
        writeFileSync(join(disk, 'test.bbl'), serializeBlocks(blocks));
      }
      const fifo = join(games, 'paused/disk/pause');
      const mkfifo = spawnSync('mkfifo', [fifo], { encoding: 'utf8' });
      expect(mkfifo.status, mkfifo.stderr).toBe(0);

      const first = cli(['fixture', 'paused']);
      await expect.poll(() => first.output, { timeout: 15_000 }).toContain('fixture:');
      expect(first.closed, first.output).toBe(false);
      expect(JSON.parse(readFileSync(join(out, 'fixture/swastika.json'), 'utf8')).length).toBeGreaterThan(0);
      expect(first.child.kill('SIGSTOP')).toBe(true);

      // Without serialization this clears fixture's crops and finishes while the first writer is paused.
      const second = cli(['fixture'], ['--no-search']);
      await expect.poll(() => second.closed || second.output.includes('Waiting for DAST output lock:'), { timeout: 15_000 }).toBe(true);
      const waited = !second.closed && second.output.includes('Waiting for DAST output lock:');
      expect.soft(existsSync(join(out, 'index.html'))).toBe(false);

      first.child.kill('SIGCONT');
      // Opening the FIFO for writing releases the first CLI's real readDisk call, without replacing any I/O.
      const writer = start(['-e', "require('node:fs').writeFileSync(process.argv[1], '')", fifo]);
      await expect.poll(() => runs.every((run) => run.closed), { timeout: 15_000 }).toBe(true);
      for (const run of [writer, first, second]) expect(await run.done, run.output).toBe(0);

      const pages = readdirSync(out, { recursive: true })
        .map(String)
        .filter((name) => name.endsWith('.html'));
      expect(pages).toEqual(expect.arrayContaining(['index.html', 'fixture/index.html', 'paused/index.html']));
      let references = 0;
      const missing: string[] = [];
      for (const page of pages) {
        const html = readFileSync(join(out, page), 'utf8');
        // Check img sources and the PNG links to turned sheets, relative to each published page.
        for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+\.png)"/g)) {
          references++;
          if (!existsSync(resolve(out, dirname(page), ref))) missing.push(`${page}: ${ref}`);
        }
      }
      expect(references).toBeGreaterThan(0);
      expect(missing).toEqual([]);
      expect(waited, second.output).toBe(true);
      expect(existsSync(join(out, '.dast-lock'))).toBe(false);
    } finally {
      for (const run of runs) {
        if (!run.closed) {
          run.child.kill('SIGCONT');
          run.child.kill('SIGKILL');
        }
      }
      await Promise.allSettled(runs.map((run) => run.done));
      rmSync(scratch, { recursive: true, force: true });
    }
  },
  60_000,
);

it('releases the output lock when rendering fails so a retry can publish', async () => {
  const scratch = scratchDir();
  const games = join(scratch, 'games');
  const out = join(scratch, 'renders');
  mkdirSync(games);
  try {
    await expect(
      withOutputLock(out, games, async () => {
        throw new Error('render failed');
      }),
    ).rejects.toThrow('render failed');
    expect(readdirSync(out)).toEqual([]);
    await withOutputLock(out, games, async () => {
      writeFileSync(join(out, 'index.html'), 'published');
    });
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe('published');
    expect(existsSync(join(out, '.dast-lock'))).toBe(false);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

/**
 * Run one locked publish beside a lock file left by someone else, until it either finishes or
 * reports that it is waiting for that lock.
 */
async function lockedRun(
  stale: string,
  log: { mock: { calls: unknown[][] } },
): Promise<{ scratch: string; lockPath: string; done: Promise<void>; finished: boolean }> {
  const scratch = scratchDir();
  const games = join(scratch, 'games');
  const out = join(scratch, 'renders');
  mkdirSync(games);
  mkdirSync(out);
  const lockPath = join(out, '.dast-lock');
  writeFileSync(lockPath, stale);
  let finished = false;
  const done = withOutputLock(out, games, async () => {
    expect(readFileSync(lockPath, 'utf8')).toBe(`${process.pid}\n`);
    writeFileSync(join(out, 'index.html'), 'published');
  }).then(() => {
    finished = true;
  });
  const waiting = () => log.mock.calls.flat().join('\n').includes('Waiting for DAST output lock:');
  await expect.poll(() => finished || waiting(), { timeout: 4_000, interval: 1 }).toBe(true);
  return {
    scratch,
    lockPath,
    done,
    get finished() {
      return finished;
    },
  };
}

it.skipIf(process.platform === 'win32')(
  'recovers a lock left by a writer that died',
  async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    // A PID that has just exited (`true` starts faster than another Node).
    const dead = spawnSync('true').pid;
    const run = await lockedRun(`${dead}\n`, log);
    try {
      expect(run.finished).toBe(true);
      await run.done;
      expect(existsSync(run.lockPath)).toBe(false);
      expect(readdirSync(dirname(run.lockPath))).toEqual(['index.html']);
      expect(log.mock.calls.flat().join('\n')).toContain(`Recovered a stale DAST output lock from PID ${dead}`);
    } finally {
      log.mockRestore();
      rmSync(run.scratch, { recursive: true, force: true });
    }
  },
  5_000,
);

it('waits for a lock held by a live process and leaves it in place', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const run = await lockedRun(`${process.pid}\n`, log);
  try {
    expect(run.finished).toBe(false);
    expect(readFileSync(run.lockPath, 'utf8')).toBe(`${process.pid}\n`);
    unlinkSync(run.lockPath);
    await run.done;
    expect(existsSync(run.lockPath)).toBe(false);
  } finally {
    log.mockRestore();
    rmSync(run.scratch, { recursive: true, force: true });
  }
}, 5_000);

it.each(['', 'not a pid'])(
  'gives an unreadable lock (%j) ten seconds to be stamped before recovering it',
  async (contents) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const run = await lockedRun(contents, log);
    try {
      const stamped = Math.floor(statSync(run.lockPath).mtimeMs);
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(stamped + 9_999);
      // Let the pending lock retry inspect the same file at each age.
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(run.finished).toBe(false);
      expect(readFileSync(run.lockPath, 'utf8')).toBe(contents);
      vi.setSystemTime(stamped + 10_001);
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(run.finished).toBe(true);
      expect(existsSync(run.lockPath)).toBe(false);
      expect(log.mock.calls.flat().join('\n')).toContain('Recovered a stale DAST output lock from PID (unreadable)');
    } finally {
      vi.useRealTimers();
      rmSync(run.lockPath, { force: true });
      await run.done;
      log.mockRestore();
      rmSync(run.scratch, { recursive: true, force: true });
    }
  },
  5_000,
);
