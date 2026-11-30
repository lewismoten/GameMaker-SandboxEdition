// Exercise DAST ownership and refused CLI retries against real fixture disks and output files.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { prepareGameOutput, prepareOutput } from './dastOutput';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
let scratch: string;
let games: string;
let out: string;

beforeEach(() => {
  mkdirSync(join(repo, '.tmp'), { recursive: true });
  scratch = mkdtempSync(join(repo, '.tmp/dast-ownership-'));
  games = join(scratch, 'games');
  out = join(scratch, 'team');
  mkdirSync(join(games, 'kit'), { recursive: true });
  mkdirSync(join(scratch, 'web/src/gfx'), { recursive: true });
  for (const file of ['dast.ts', 'dastOutput.ts']) copyFileSync(join(repo, 'games/kit', file), join(games, 'kit', file));
  copyFileSync(join(repo, 'web/src/gfx/levelPicture.ts'), join(scratch, 'web/src/gfx/levelPicture.ts'));
  for (const id of ['fixture', 'second']) {
    mkdirSync(join(games, id, 'disk'), { recursive: true });
    writeFileSync(join(games, id, 'disk/fixture.gam'), serializeGame(newGame()));
    writeFileSync(join(games, id, 'about.json'), '{}');
  }
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function run(...ids: string[]) {
  return spawnSync(process.execPath, [join(repo, 'node_modules/vite-node/vite-node.mjs'), join(games, 'kit/dast.ts'), '--', ...ids, '--out', out], {
    cwd: scratch,
    encoding: 'utf8',
  });
}

it('preserves a foreign index on an unrelated retry after refusing a game destination', () => {
  mkdirSync(join(out, 'fixture'), { recursive: true });
  writeFileSync(join(out, 'fixture/keep.txt'), 'Keep this file');
  const first = run('fixture');
  expect(first.status, first.stderr).toBe(1);
  expect(readFileSync(join(out, 'fixture/keep.txt'), 'utf8')).toBe('Keep this file');
  expect.soft(existsSync(join(out, '.dast-output'))).toBe(false);

  writeFileSync(join(out, 'index.html'), 'Team gallery');
  const second = run('second');
  expect.soft(second.status, second.stderr).toBe(1);
  expect.soft(readFileSync(join(out, 'index.html'), 'utf8')).toBe('Team gallery');
  expect(existsSync(join(out, '.dast-output'))).toBe(false);
  expect(existsSync(join(out, 'second'))).toBe(false);
  expect(readFileSync(join(out, 'fixture/keep.txt'), 'utf8')).toBe('Keep this file');
});

it.each(['keep.txt', 'index.html', 'candidates.json', '.dast-output'])('preserves an unmarked root containing %s', (name) => {
  mkdirSync(out);
  writeFileSync(join(out, name), 'Foreign content');
  expect(() => prepareOutput(out, games)).toThrow();
  expect(readFileSync(join(out, name), 'utf8')).toBe('Foreign content');
  if (name !== '.dast-output') expect(existsSync(join(out, '.dast-output'))).toBe(false);
});

it('leaves an empty root unmarked when the requested game name is refused', () => {
  mkdirSync(out);
  prepareOutput(out, games);
  expect(() => prepareGameOutput(out, '..')).toThrow(/game directory name/);
  expect(existsSync(join(out, '.dast-output'))).toBe(false);
});

it.each([false, true])('checks an unmarked game destination before writing any marker (root marked: %s)', (marked) => {
  mkdirSync(join(out, 'fixture'), { recursive: true });
  if (marked) writeFileSync(join(out, '.dast-output'), 'DAST reports\n');
  writeFileSync(join(out, 'fixture/keep.txt'), 'Keep this file');
  if (marked) prepareOutput(out, games);
  expect(() => prepareGameOutput(out, 'fixture')).toThrow(/DAST output marker/);
  expect(readFileSync(join(out, 'fixture/keep.txt'), 'utf8')).toBe('Keep this file');
  expect(existsSync(join(out, '.dast-output'))).toBe(marked);
  if (marked) expect(readFileSync(join(out, '.dast-output'), 'utf8')).toBe('DAST reports\n');
});

it.each(['games', 'parent', 'disk', 'descendant', 'symlink child'])('refuses an overlapping %s without writing a marker or descendant', (kind) => {
  const link = join(scratch, 'linked-games');
  symlinkSync(games, link, 'dir');
  const dest = {
    games,
    parent: scratch,
    disk: join(games, 'fixture/disk'),
    descendant: join(games, 'fixture/new-output'),
    'symlink child': join(link, 'new-output'),
  }[kind]!;
  expect(() => prepareOutput(dest, games)).toThrow(/overlap/i);
  expect(existsSync(join(dest, '.dast-output'))).toBe(false);
  expect(existsSync(join(games, 'fixture/new-output'))).toBe(false);
  expect(existsSync(join(games, 'new-output'))).toBe(false);
});

it.each([false, true])('renders and refreshes reports in an empty root (already exists: %s)', (existing) => {
  if (existing) mkdirSync(out);
  const first = run('fixture');
  expect(first.status, first.stderr).toBe(0);
  expect(readFileSync(join(out, '.dast-output'), 'utf8')).toBe('DAST reports\n');
  expect(readFileSync(join(out, 'fixture/.dast-output'), 'utf8')).toBe('DAST game: fixture\n');
  const index = readFileSync(join(out, 'index.html'), 'utf8');
  const second = run('fixture');
  expect(second.status, second.stderr).toBe(0);
  expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe(index);
  expect(existsSync(join(out, 'fixture/index.html'))).toBe(true);
});

it.each([
  ['fixture', 'a/b'],
  ['..', 'fixture'],
  ['fixture', 'second', '.'],
])('rejects invalid IDs %j before touching a seeded report', (...ids) => {
  expect(run('fixture').status).toBe(0);
  const files = ['index.html', 'candidates.json', '.dast-output', 'fixture/.dast-output', 'fixture/index.html'];
  const before = files.map((f) => readFileSync(join(out, f)));
  const result = run(...ids);
  expect(result.status).not.toBe(0);
  expect(result.stderr).toMatch(/game directory name/);
  files.forEach((f, i) => expect(readFileSync(join(out, f)).equals(before[i]!), f).toBe(true));
  expect(existsSync(join(out, 'second'))).toBe(false);
});
