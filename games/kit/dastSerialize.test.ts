// Force overlapping real CLI writers; a FIFO keeps the first run from publishing its root index.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { newBlockSet, serializeBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { withOutputLock } from './dastOutput';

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
