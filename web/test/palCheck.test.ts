// Run the palette audit against isolated disk fixtures through its real CLI.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADVTYPE, emptyScene, newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { afterEach, beforeEach, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
let fixture: string;
let disk: string;

beforeEach(() => {
  const scratch = join(root, '.tmp');
  mkdirSync(scratch, { recursive: true });
  fixture = mkdtempSync(join(scratch, 'pal-check-'));
  disk = join(fixture, 'disk');
  mkdirSync(disk);
});

afterEach(() => rmSync(fixture, { recursive: true, force: true }));

function check() {
  return spawnSync(
    join(root, 'node_modules/.bin/vite-node'),
    ['-c', join(root, 'scripts/game-build.config.mjs'), join(root, 'games/kit/palCheck.ts'), relative(join(root, 'games'), fixture)],
    { cwd: join(root, 'web'), encoding: 'utf8' },
  );
}

it('reports duplicate uppercase DOS palettes and exits with a failure', () => {
  writeFileSync(join(disk, 'A.PAL'), new Uint8Array(768).fill(1));
  writeFileSync(join(disk, 'B.PAL'), new Uint8Array(768).fill(1));
  writeFileSync(join(disk, 'C.PAL'), new Uint8Array(768).fill(2));
  const result = check();
  expect(result.stderr).toBe('');
  expect(result.stdout).toContain('identical palettes A.PAL, B.PAL');
  expect(result.stdout).toContain('1 problem');
  expect(result.status).toBe(1);
});

it('reports the duplicate palette pair when the disk also contains a directory', () => {
  mkdirSync(join(disk, 'BOARDS'));
  const palette = new Uint8Array(768).fill(1);
  writeFileSync(join(disk, 'a.pal'), palette);
  writeFileSync(join(disk, 'b.pal'), palette);

  const result = check();
  expect(result.stderr).toBe('');
  expect(result.stdout.trim().split('\n')).toEqual([`${relative(join(root, 'games'), fixture)}: identical palettes a.pal, b.pal`, '1 problem']);
  expect(result.status).toBe(1);
});

it('follows file links for palettes and games but skips directory links', () => {
  writeFileSync(join(disk, 'A.PAL'), new Uint8Array(768).fill(1));
  symlinkSync('A.PAL', join(disk, 'B.PAL'));
  const game = newGame('T');
  const scene = emptyScene(ADVTYPE);
  scene.files[0] = 'B.PAL';
  game.scenes = [scene];
  writeFileSync(join(fixture, 'game'), serializeGame(game));
  symlinkSync('../game', join(disk, 'G.GAM'));
  mkdirSync(join(fixture, 'folder'));
  symlinkSync('../folder', join(disk, 'DIR.PAL'));
  const result = check();
  expect(result.stderr).toBe('');
  expect(result.stdout).toContain('identical palettes B.PAL, A.PAL');
  expect(result.status).toBe(1);
});
