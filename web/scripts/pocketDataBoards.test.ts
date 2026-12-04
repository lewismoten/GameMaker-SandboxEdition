// Loose-card exports keep display settings regardless of directory casing.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { expect, it } from 'vitest';

it('preserves board settings and downloaded games while replacing loose files', () => {
  mkdirSync(resolve('../.tmp'), { recursive: true });
  const root = mkdtempSync(resolve('../.tmp/pocket-card-'));
  try {
    const pocket = join(root, 'pocket');
    for (const name of ['boards', 'BOARDS']) {
      mkdirSync(join(pocket, name), { recursive: true });
      writeFileSync(join(pocket, name, 'settings.txt'), name);
    }
    writeFileSync(join(pocket, 'download.GMP'), 'download');
    writeFileSync(join(pocket, 'old.txt'), 'old');
    const result = spawnSync(process.execPath, [require.resolve('vite-node/vite-node.mjs'), 'scripts/pocketData.ts', '--out', root, '--only', 'nonexistent'], {
      encoding: 'utf8',
    });
    expect(result.status, result.stderr).toBe(0);
    for (const name of ['boards', 'BOARDS']) expect(readFileSync(join(pocket, name, 'settings.txt'), 'utf8')).toBe(name);
    expect(readFileSync(join(pocket, 'download.GMP'), 'utf8')).toBe('download');
    expect(existsSync(join(pocket, 'old.txt'))).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000); // spawns vite-node, which starts slowly on a busy machine
