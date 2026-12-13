// Exercise the DAST writer lock with real CLI processes paused during acquisition, recovery and publication.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  rmdirSync,
  statSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as retrySleep } from 'node:timers/promises';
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
  setTimeout: vi.fn(() => new Promise<void>((resolve) => setImmediate(resolve))),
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

function checkIndexes(out: string, game: string): void {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const candidates = JSON.parse(readFileSync(join(out, 'candidates.json'), 'utf8')) as {
    game: string;
    crop: string;
    kind: string;
    where: string;
    count: number;
    rot: number;
    mirror: number;
  }[];
  expect(candidates).toEqual(JSON.parse(readFileSync(join(out, game, 'swastika.json'), 'utf8')));
  expect(html.match(/Swastika-like candidates \((\d+)\)/)?.[1]).toBe(String(candidates.length));
  const rows = Array.from(html.matchAll(/<tr><td><a href="[^"]+">([^<]+)<\/a>(?:<td>\d+){4}<td>(\d+)/g), ([, id, count]) => [id, Number(count)]);
  expect(rows).toEqual([[game, candidates.length]]);
  const crops = Array.from(html.matchAll(/<img src="([^"]+)"/g), ([, src]) => src);
  expect(crops).toEqual(candidates.map((c) => `${c.game}/${c.crop}`));
  const captions = Array.from(html.matchAll(/<figcaption>([^<]*)<\/figcaption>/g), ([, caption]) => caption);
  expect(captions).toEqual(candidates.map((c) => `${c.game}: ${c.kind}, ${c.where} (x${c.count}; turn ${c.rot}, mirror ${c.mirror})`));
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
  const first = cli(['paused'], [], ['before-stamp', 'between-indexes']);
  await observe(first, 'PAUSE before-stamp');
  // Cross the legacy blank-lock grace period without sleeping for ten seconds.
  for (const name of readdirSync(out)) ageLock(join(out, name));

  const second = cli(['fixture'], ['--no-search'], ['between-indexes']);
  await observe(second, betweenIndexes);
  expect(JSON.parse(readFileSync(join(out, 'candidates.json'), 'utf8'))).toEqual([]);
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
  expect(JSON.parse(readFileSync(join(out, 'paused/swastika.json'), 'utf8')).length).toBeGreaterThan(0);
  checkIndexes(out, 'paused');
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
    checkIndexes(out, 'paused');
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

// Leave the contender running until the test releases its fixture, observes recovery or reaches the deadline.
function lockedRun(contents: string, ageMs = 0, stamp?: string) {
  const scratch = scratchDir();
  const games = join(scratch, 'games');
  const out = join(scratch, 'renders');
  mkdirSync(games);
  mkdirSync(out);
  const lockPath = join(out, '.dast-lock');
  if (stamp) mkdirSync(lockPath);
  const stampPath = stamp ? join(lockPath, stamp) : lockPath;
  writeFileSync(stampPath, contents);
  if (ageMs) {
    const aged = new Date(Date.now() - ageMs);
    utimesSync(stampPath, aged, aged);
    if (stamp) utimesSync(lockPath, aged, aged);
  }
  const original = statSync(stampPath);
  function releaseFixture(): void {
    const current = statSync(stampPath, { throwIfNoEntry: false });
    if (!current?.isFile() || current.dev !== original.dev || current.ino !== original.ino) return;
    unlinkSync(stampPath);
    if (stamp) rmdirSync(lockPath);
  }
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const publish = vi.fn(async () => {
    const [owner] = readdirSync(lockPath);
    expect(readFileSync(join(lockPath, owner), 'utf8')).toBe(`${process.pid}\n`);
    writeFileSync(join(out, 'index.html'), 'published');
  });
  const done = withOutputLock(out, games, publish);
  // Each test checks the outcome. Cleanup also joins a publisher that rejects.
  const settled = done.catch(() => undefined);
  onTestFinished(async () => {
    try {
      try {
        releaseFixture();
      } finally {
        await settled;
      }
    } finally {
      vi.useRealTimers();
      log.mockRestore();
      rmSync(scratch, { recursive: true, force: true });
    }
  });
  return { lockPath, stampPath, original, releaseFixture, log, publish, done };
}

async function expectAnotherWait(): Promise<void> {
  vi.mocked(retrySleep).mockClear();
  await expect.poll(() => vi.mocked(retrySleep).mock.calls.length, { timeout: 4_000, interval: 1 }).toBeGreaterThan(0);
}

const minuteOld = 60_000;
const lockFormats = ['legacy file', 'stamped directory'] as const;

it.each(lockFormats)('recovers a minute-old %s left by a writer that died', async (format) => {
  const child = spawnSync(process.execPath, ['-e', '']);
  expect(child.status).toBe(0);
  const run = lockedRun(`${child.pid}\n`, minuteOld, format === 'stamped directory' ? `${child.pid}-${randomUUID()}` : undefined);
  await run.done;
  expect(run.publish).toHaveBeenCalledOnce();
  expect(readdirSync(dirname(run.lockPath))).toEqual(['index.html']);
  expect(run.log).toHaveBeenCalledWith(`Recovered a stale DAST output lock from PID ${child.pid}: ${run.lockPath}`);
});

it('publishes when the owner releases its minute-old lock before the deadline', async () => {
  const run = lockedRun(`${process.pid}\n`, minuteOld);
  await expectAnotherWait();
  expect(run.publish).not.toHaveBeenCalled();
  run.releaseFixture();
  await run.done;
  expect(readdirSync(dirname(run.lockPath))).toEqual(['index.html']);
});

it.each(lockFormats)('waits for the live PID in a minute-old %s and reports it if the wait expires', async (format) => {
  vi.useFakeTimers({ toFake: ['performance'] });
  const contents = `${process.pid}\n`;
  const run = lockedRun(contents, minuteOld, format === 'stamped directory' ? `${process.pid}-${randomUUID()}` : undefined);
  // The same minute-old stamp must survive both ordinary contention and the deadline.
  function expectOwner(): void {
    expect(run.publish).not.toHaveBeenCalled();
    expect(readFileSync(run.stampPath, 'utf8')).toBe(contents);
    const { dev, ino, mtimeMs } = run.original;
    expect(statSync(run.stampPath)).toMatchObject({ dev, ino, mtimeMs });
  }
  vi.advanceTimersByTime(5 * 60_000 - 1);
  await expectAnotherWait();
  expect(run.log).toHaveBeenCalledWith(`${waitingForLock} ${run.lockPath}`);
  expectOwner();
  vi.advanceTimersByTime(1);
  await expect(run.done).rejects.toThrow(`Timed out waiting for DAST output lock naming live PID ${process.pid}: ${run.lockPath}`);
  expectOwner();
  expect(readdirSync(dirname(run.lockPath))).toEqual(['.dast-lock']);
});

it.each(['', 'not a pid'])('gives an unreadable lock (%j) ten seconds to be stamped before recovering it', async (contents) => {
  const run = lockedRun(contents);
  const stamped = Math.floor(run.original.mtimeMs);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(stamped + 9_999);
  await expectAnotherWait();
  expect(run.publish).not.toHaveBeenCalled();
  expect(readFileSync(run.lockPath, 'utf8')).toBe(contents);
  vi.setSystemTime(stamped + 10_001);
  await expect.poll(() => existsSync(join(dirname(run.lockPath), 'index.html')) && !existsSync(run.lockPath), { timeout: 4_000, interval: 1 }).toBe(true);
  await run.done;
  expect(run.log).toHaveBeenCalledWith(`Recovered a stale DAST output lock from PID (unreadable): ${run.lockPath}`);
});
