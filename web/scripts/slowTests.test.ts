// Exercise the read-only check against Vitest's expanded names, including names in other files.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

it('checks generated titles in their own file and reports each stale entry', () => {
  const scratch = resolve('../.tmp');
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, 'slow-names-'));
  try {
    mkdirSync(join(root, 'test'));
    mkdirSync(join(root, 'scripts'));
    copyFileSync('scripts/slowTests.ts', join(root, 'scripts/slowTests.ts'));
    writeFileSync(join(root, 'vitest.config.mjs'), 'export default {};');
    writeFileSync(
      join(root, 'test/rows.test.ts'),
      `import { describe, it } from 'vitest';
      describe('rows', () => it.each([1, 2])('case %i', () => { throw Error('should only collect') }));`,
    );
    writeFileSync(join(root, 'test/other.test.ts'), "import { it } from 'vitest'; it('old name', () => {});");
    const manifest = join(root, 'test/slowTests.json');
    const run = () =>
      spawnSync(process.execPath, [resolve('../node_modules/vite-node/vite-node.mjs'), 'scripts/slowTests.ts', '--check'], { cwd: root, encoding: 'utf8' });
    const tests = { 'test/rows.test.ts': ['rows > case 1', 'rows > case 2'], 'test/other.test.ts': ['old name'] };
    writeFileSync(manifest, JSON.stringify({ files: {}, tests }));
    const clean = run();
    expect(clean.status, clean.stdout + clean.stderr).toBe(0);
    tests['test/rows.test.ts'].push('old name');
    const stale = JSON.stringify({ files: {}, tests: { ...tests, 'test/removed.test.ts': ['missing file'] } });
    writeFileSync(manifest, stale);
    const drift = run();
    expect(drift.status).toBe(1);
    expect(drift.stderr).toContain('test/rows.test.ts > old name');
    expect(drift.stderr).toContain('test/removed.test.ts > missing file');
    expect(drift.stdout).toContain('2 stored slow test names missing');
    expect(readFileSync(manifest, 'utf8')).toBe(stale);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
