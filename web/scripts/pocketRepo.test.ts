// Pocket host checks must find a sibling clone even when the common parent contains spaces.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';
import { expect, it } from 'vitest';

it.each([false, true])('does not skip an existing Pocket clone under a spaced parent (override: %s)', (override) => {
  const scratch = fileURLToPath(new URL('../../.tmp/', import.meta.url));
  mkdirSync(scratch, { recursive: true });
  const parent = mkdtempSync(join(scratch, 'Pocket work '));
  try {
    const scripts = join(parent, 'GameMaker/web/scripts');
    const pocket = join(parent, override ? 'custom pocket' : 'gamemaker-pocket');
    mkdirSync(scripts, { recursive: true });
    mkdirSync(join(pocket, 'src'), { recursive: true });
    const module = join(scripts, 'pocketRepo.mjs');
    const source = readFileSync(new URL('./pocketRepo.ts', import.meta.url), 'utf8');
    writeFileSync(module, transformSync(source, { loader: 'ts', format: 'esm' }).code);
    const env = { ...process.env };
    delete env.GAMEMAKER_POCKET_DIR;
    if (override) env.GAMEMAKER_POCKET_DIR = pocket;
    const output = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { pocketRepoDir, requirePocketRepo } from ${JSON.stringify(pathToFileURL(module).href)};
console.log(pocketRepoDir);
requirePocketRepo('fixture');
console.log('checked');`,
      ],
      { env, encoding: 'utf8' },
    );
    expect(output).toBe(`${resolve(pocket)}/\nchecked\n`);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
