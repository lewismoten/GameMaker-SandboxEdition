// The color check must notice a firmware regression even on a level with an all-black palette.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { pocketRepoDir } from './pocketRepo';

const web = fileURLToPath(new URL('../', import.meta.url));
it.skipIf(!existsSync(join(pocketRepoDir, 'src')))('rejects an unswapped panel word', () => {
  const scratch = join(web, '../.tmp');
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, 'pocket-color-'));
  try {
    const src = join(dir, 'src');
    cpSync(join(pocketRepoDir, 'src'), src, { recursive: true });
    const main = join(src, 'main.cpp');
    const swapped = readFileSync(main, 'utf8');
    const unswapped = swapped.replace('return (uint16_t)((v << 8) | (v >> 8));', 'return v;');
    expect(unswapped).not.toBe(swapped);
    writeFileSync(main, unswapped);

    const cwd = join(dir, 'web');
    const disk = join(dir, 'games/first-steps/disk');
    mkdirSync(cwd);
    mkdirSync(disk, { recursive: true });
    writeFileSync(join(disk, 'walk.map'), Buffer.alloc(22000));
    writeFileSync(join(disk, 'steps.bbl'), Buffer.alloc(63000));
    writeFileSync(join(disk, 'steps.pal'), Buffer.alloc(768));
    const result = spawnSync(process.execPath, [require.resolve('vite-node/vite-node.mjs'), '--root', web, join(web, 'scripts/pocketColorCheck.ts')], {
      cwd,
      env: { ...process.env, GAMEMAKER_POCKET_DIR: dir, TMPDIR: dir },
      encoding: 'utf8',
    });
    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain('expected f8 00, got 00 f8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
