// Use plain Node so workspace source aliases cannot conceal missing mesh build entries.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('loads every advertised mesh module through the tools runtime export map', () => {
  const cwd = fileURLToPath(new URL('../packages/tools/', import.meta.url));
  const names = readdirSync(new URL('../packages/tools/src/mesh/', import.meta.url))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .map((name) => '@lewismoten/gamemaker-sandbox-tools/mesh/' + name.slice(0, -3));
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `for (const name of ${JSON.stringify(names)}) await import(name);`], {
    cwd,
    encoding: 'utf8',
  });
  expect(result.status, result.stderr).toBe(0);
});
