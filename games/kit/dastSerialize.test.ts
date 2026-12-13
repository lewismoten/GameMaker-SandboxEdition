// Exercise the DAST writer lock with real CLI processes paused during acquisition, recovery and publication.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, onTestFinished, vi } from 'vitest';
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
  scratch: string;
  output: string;
  closed: boolean;
  done: Promise<number | null>;
}

function scratchDir(): string {
  mkdirSync(join(repo, '.tmp'), { recursive: true });
  return mkdtempSync(join(repo, '.tmp/dast-serialize-'));
}

function writers() {
  const scratch = scratchDir();
  const games = join(scratch, 'games');
  const out = join(scratch, 'renders');
  const runs: Run[] = [];
  function start(args: string[], pauses: string[] = []): Run {
    const child = spawn(process.execPath, args, {
      cwd: scratch,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, DAST_TEST_PAUSES: pauses.join(','), DAST_TEST_OUT: out },
    });
    const run = { child, scratch, output: '', closed: false, done: Promise.resolve<number | null>(null) };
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
  const cli = (ids: string[], extra: string[] = [], pauses: string[] = []) =>
    start(
      [
        ...(pauses.length ? ['--require', join(repo, 'games/kit/test/dastPause.cjs')] : []),
        join(repo, 'node_modules/vite-node/vite-node.mjs'),
        join(games, 'kit/dast.ts'),
        '--',
        ...ids,
        '--out',
        out,
        ...extra,
      ],
      pauses,
    );
  onTestFinished(async () => {
    for (const run of runs) {
      if (!run.closed) {
        if (process.platform !== 'win32') run.child.kill('SIGCONT');
        run.child.kill('SIGKILL');
      }
    }
    await Promise.allSettled(runs.map((run) => run.done));
    rmSync(scratch, { recursive: true, force: true });
  });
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
  return { games, out, cli, runs, start };
}

it.skipIf(process.platform === 'win32')(
  'serializes overlapping CLI renders through both indexes without leaving missing image references',
  async () => {
    const { games, out, cli, runs, start } = writers();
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
  },
  60_000,
);

const waitingForLock = 'Waiting for DAST output lock:';
const betweenIndexes = 'PAUSE between-indexes';

async function observe(run: Run, ...events: string[]): Promise<void> {
  await expect.poll(() => run.closed || events.some((event) => run.output.includes(event)), { timeout: 15_000 }).toBe(true);
  expect(run.closed, run.output).toBe(false);
}

function resume(run: Run): void {
  writeFileSync(join(run.scratch, `resume-${run.child.pid}`), '');
}

function checkIndexes(out: string): void {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const candidates = JSON.parse(readFileSync(join(out, 'candidates.json'), 'utf8')) as { game: string; crop: string }[];
  expect.soft(html.match(/Swastika-like candidates \((\d+)\)/)?.[1]).toBe(String(candidates.length));
  expect.soft(Array.from(html.matchAll(/<img src="([^"]+)"/g), (match) => match[1])).toEqual(candidates.map(({ game, crop }) => `${game}/${crop}`));
}

// Age the public lock and its PID stamp equally in the current and legacy layouts.
function ageLock(path: string): void {
  const old = new Date(Date.now() - 60_000);
  utimesSync(path, old, old);
  if (statSync(path).isDirectory()) {
    for (const entry of readdirSync(path)) utimesSync(join(path, entry), old, old);
  }
}

it('Q769 keeps a writer paused before its PID stamp out of an ongoing publish', async () => {
  const { out, cli } = writers();
  const first = cli(['paused'], ['--no-search'], ['before-stamp', 'between-indexes']);
  await observe(first, 'PAUSE before-stamp');
  // Cross the legacy blank-lock grace period without sleeping for ten seconds.
  for (const name of readdirSync(out)) ageLock(join(out, name));

  const second = cli(['fixture'], [], ['between-indexes']);
  await observe(second, betweenIndexes);
  expect(JSON.parse(readFileSync(join(out, 'candidates.json'), 'utf8')).length).toBeGreaterThan(0);
  resume(first);
  await observe(first, betweenIndexes, waitingForLock);
  const overlap = first.output.includes(betweenIndexes);
  if (overlap) {
    resume(first);
    expect(await first.done, first.output).toBe(0);
  }
  resume(second);
  expect(await second.done, second.output).toBe(0);
  if (!overlap) {
    await observe(first, betweenIndexes);
    resume(first);
    expect(await first.done, first.output).toBe(0);
  }
  checkIndexes(out);
  expect(overlap, second.output + first.output).toBe(false);
}, 60_000);

it.each(['legacy file', 'crashed writer'])(
  'Q770 keeps a delayed recovery of a %s from removing the live successor',
  async (kind) => {
    const { out, cli, runs } = writers();
    let deadPid: number;
    if (kind === 'legacy file') {
      deadPid = spawnSync(process.execPath, ['-e', '']).pid;
      mkdirSync(out);
      writeFileSync(join(out, '.dast-output'), 'DAST reports\n');
      writeFileSync(join(out, '.dast-lock'), `${deadPid}\n`);
    } else {
      const crashed = cli(['fixture'], [], ['between-indexes']);
      await observe(crashed, betweenIndexes);
      deadPid = crashed.child.pid!;
      crashed.child.kill('SIGKILL');
      await crashed.done;
    }
    ageLock(join(out, '.dast-lock'));
    const delayed = cli(['paused'], [], ['before-recovery', 'after-recovery']);
    await observe(delayed, 'PAUSE before-recovery');
    const successor = cli(['fixture'], [], ['between-indexes']);
    await observe(successor, betweenIndexes);
    ageLock(join(out, '.dast-lock'));
    resume(delayed);
    await observe(delayed, 'PAUSE after-recovery');
    const third = cli(['paused'], ['--no-search'], ['between-indexes']);
    await observe(third, betweenIndexes, waitingForLock);
    const overlap = third.output.includes(betweenIndexes);
    resume(delayed);
    await observe(delayed, waitingForLock);
    if (overlap) {
      resume(third);
      expect(await third.done, third.output).toBe(0);
    }
    resume(successor);
    expect(await successor.done, successor.output).toBe(0);
    if (!overlap) {
      await observe(third, betweenIndexes);
      resume(third);
      expect(await third.done, third.output).toBe(0);
    }
    expect(await delayed.done, delayed.output).toBe(0);
    checkIndexes(out);
    expect.soft(readdirSync(out).filter((name) => name.startsWith('.dast') && name !== '.dast-output')).toEqual([]);
    const recoveries = runs.flatMap((run) => run.output.split('\n').filter((line) => line.startsWith('Recovered a stale DAST output lock')));
    expect(recoveries).toHaveLength(1);
    expect(recoveries[0]).toContain(`PID ${deadPid}:`);
    expect(overlap, successor.output + delayed.output + third.output).toBe(false);
  },
  60_000,
);

it('cleans abandoned private claims from before and after the stamp was written', async () => {
  const scratch = scratchDir();
  const games = join(scratch, 'games');
  const out = join(scratch, 'renders');
  mkdirSync(games);
  mkdirSync(out);
  try {
    const dead = spawnSync(process.execPath, ['-e', '']).pid;
    for (const stamped of [false, true]) {
      const token = `${dead}-${randomUUID()}`;
      const dir = join(out, '.dast-claim-' + token);
      mkdirSync(dir);
      if (stamped) writeFileSync(join(dir, token), `${dead}\n`);
    }
    await withOutputLock(out, games, async () => writeFileSync(join(out, 'index.html'), 'published'));
    expect(readdirSync(out)).toEqual(['index.html']);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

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
  ageMs = 0,
): Promise<{ scratch: string; lockPath: string; done: Promise<void>; finished: boolean }> {
  const scratch = scratchDir();
  const games = join(scratch, 'games');
  const out = join(scratch, 'renders');
  mkdirSync(games);
  mkdirSync(out);
  const lockPath = join(out, '.dast-lock');
  writeFileSync(lockPath, stale);
  if (ageMs) {
    const aged = new Date(Date.now() - ageMs);
    utimesSync(lockPath, aged, aged);
  }
  let finished = false;
  const done = withOutputLock(out, games, async () => {
    const [stamp] = readdirSync(lockPath);
    expect(readFileSync(join(lockPath, stamp), 'utf8')).toBe(`${process.pid}\n`);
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
  'recovers a minute-old lock left by a writer that died',
  async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    // A PID that has just exited (`true` starts faster than another Node).
    const dead = spawnSync('true').pid;
    const run = await lockedRun(`${dead}\n`, log, 60_000);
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

it('waits for the live PID in a minute-old lock until release', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const run = await lockedRun(`${process.pid}\n`, log, 60_000);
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
      await expect.poll(() => run.finished, { interval: 1 }).toBe(true);
      expect(existsSync(run.lockPath)).toBe(false);
      expect(log.mock.calls.flat().join('\n')).toContain('Recovered a stale DAST output lock from PID (unreadable)');
    } finally {
      vi.useRealTimers();
      try {
        if (statSync(run.lockPath, { throwIfNoEntry: false })?.isFile()) unlinkSync(run.lockPath);
        await run.done;
      } finally {
        log.mockRestore();
        rmSync(run.scratch, { recursive: true, force: true });
      }
    }
  },
  5_000,
);
