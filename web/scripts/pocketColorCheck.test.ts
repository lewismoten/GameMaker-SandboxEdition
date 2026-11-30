// The color check must notice a firmware regression, even though its fixture is a synthetic level.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pocketRepoDir } from './pocketRepo';

const web = fileURLToPath(new URL('../', import.meta.url));

// Deterministic bytes below `limit`, so the fixture has many blocks, colors and positions.
function noise(n: number, limit: number): Buffer {
  const out = Buffer.alloc(n);
  let s = 12345;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    out[i] = (s >>> 16) % limit;
  }
  return out;
}

// Run the checker against a copy of the firmware source that `mutate` has changed; the change must match.
function check(mutate: (main: string) => string): { status: number | null; stderr: string; stdout: string } {
  const scratch = join(web, '../.tmp');
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, 'pocket-color-'));
  try {
    const src = join(dir, 'src');
    cpSync(join(pocketRepoDir, 'src'), src, { recursive: true });
    const main = join(src, 'main.cpp');
    const before = readFileSync(main, 'utf8');
    const after = mutate(before);
    expect(after === before).toBe(false);
    writeFileSync(main, after);

    const cwd = join(dir, 'web');
    const disk = join(dir, 'games/first-steps/disk');
    mkdirSync(cwd);
    mkdirSync(disk, { recursive: true });
    writeFileSync(join(disk, 'walk.map'), noise(22000, 8));
    writeFileSync(join(disk, 'steps.bbl'), noise(63000, 256));
    writeFileSync(join(disk, 'steps.pal'), noise(768, 64));
    const result = spawnSync(
      process.execPath,
      [require.resolve('vite-node/vite-node.mjs'), '--root', web, join(web, 'scripts/pocketColorCheck.ts'), join(dir, 'out.png')],
      {
        cwd,
        env: { ...process.env, GAMEMAKER_POCKET_DIR: dir, TMPDIR: dir },
        encoding: 'utf8',
        timeout: 180_000,
      },
    );
    return { status: result.status, stderr: result.stderr, stdout: result.stdout };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const replaceOnce = (text: string, pattern: RegExp, to: string): string => {
  expect(pattern.test(text), `${pattern} matches the firmware source`).toBe(true);
  return text.replace(pattern, to);
};
const failing = (r: ReturnType<typeof check>, text: string): void => {
  expect(r.status, r.stderr + r.stdout).not.toBe(0);
  expect(r.stderr + r.stdout).toContain(text);
};

describe.skipIf(!existsSync(join(pocketRepoDir, 'src')))('pocket color check', () => {
  it('rejects an unswapped panel word', { timeout: 200_000 }, () => {
    failing(
      check((m) => replaceOnce(m, /return\s*\(uint16_t\)\s*\(\s*\(v\s*<<\s*8\)\s*\|\s*\(v\s*>>\s*8\)\s*\)\s*;/, 'return v;')),
      'expected f8 00, got 00 f8',
    );
  });
  it('rejects green reduced to 5 bits', { timeout: 200_000 }, () => {
    failing(
      check((m) => replaceOnce(m, /\(g\s*&\s*0xFC\)/, '(g & 0xF8)')),
      'Pocket color',
    );
  });
  it('rejects the opposite panel swap setting', { timeout: 200_000 }, () => {
    failing(
      check((m) => replaceOnce(m, /setSwapBytes\(\s*false\s*\)/, 'setSwapBytes(true)')),
      'Pocket color',
    );
  });
  it('rejects a level palette refresh that clears to black', { timeout: 200_000 }, () => {
    failing(
      check((m) => replaceOnce(m, /(static void refreshPalette\(\)\s*\{[\s\S]*?)pal\[i\]\s*=\s*panel565\([^;]*\);/, '$1pal[i] = 0;')),
      'Pocket color',
    );
  });
  it('rejects a palette loop that drifts from the others', { timeout: 200_000 }, () => {
    failing(
      check((m) =>
        replaceOnce(
          m,
          /(for \(int i = 0; i < 256; i\+\+\) \{\s*auto v8[^\n]*\n\s*pal\[i\] = panel565\()v8\(assets\.pal\[i \* 3\]\)/,
          '$10*v8(assets.pal[i * 3])',
        ),
      ),
      'palette loops',
    );
  });
  it('rejects a dirty rectangle drawn from the wrong origin', { timeout: 200_000 }, () => {
    failing(
      check((m) => replaceOnce(m, /view\.fromX\(X\)/, 'view.fromX(X - X0)')),
      'dirty rectangle',
    );
  });
  it('accepts equivalent reformatting of the firmware source', { timeout: 200_000 }, () => {
    const r = check((m) => {
      const swapped = replaceOnce(m, /\(v\s*<<\s*8\)\s*\|\s*\(v\s*>>\s*8\)/, '(v >> 8) | (v << 8)');
      return replaceOnce(swapped, /(\*o\+\+ = [^\n]*)\n\s*\}\n/, '$1 }\n');
    });
    expect(r.status, r.stderr + r.stdout).toBe(0);
  });
});
