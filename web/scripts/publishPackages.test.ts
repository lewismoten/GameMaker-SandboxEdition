// Run the workflow's actual Bash loop with local command stubs; never contact a registry.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const workflow = readFileSync(join(root, '.github/workflows/publish-packages.yml'), 'utf8');
const loop = workflow
  .split('      - name: Publish and release\n')[1]
  .split('        run: |\n')[1]
  .split('        env:\n')[0]
  .replace(/^ {10}/gm, '')
  .replace('${{ steps.pick.outputs.todo }}', 'engine archives');

function replay(fail: string, published = '') {
  mkdirSync(join(root, '.tmp'), { recursive: true });
  const dir = mkdtempSync(join(root, '.tmp/publish-'));
  mkdirSync(join(dir, 'bin'));
  for (const pkg of ['engine', 'archives']) {
    const target = join(dir, 'web/packages', pkg);
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, 'package.json'), JSON.stringify({ name: `@test/${pkg}`, version: '1.0.0' }));
  }
  mkdirSync(join(dir, 'scripts/release'), { recursive: true });
  writeFileSync(
    join(dir, 'scripts/release/section.mjs'),
    `
    import { appendFileSync } from 'node:fs';
    appendFileSync(process.env.TRACE, 'notes\\n');
    process.exit(process.env.FAIL === 'notes' ? 1 : 0);
  `,
  );
  writeFileSync(
    join(dir, 'bin/npm'),
    `#!/bin/bash
set -eu
echo "$1" >> "$TRACE"
case "$1" in
  run) [[ "$FAIL" != sbom ]] ;;
  pack) echo '[{"filename":"package.tgz","integrity":"sha512-local"}]' ;;
  publish) [[ -z "$PUBLISHED" && "$FAIL" != publish ]] ;;
  view) [[ "$PUBLISHED" != missing ]]; printf '%s\\n' "$PUBLISHED" ;;
  *) exit 99 ;;
esac
`,
    { mode: 0o755 },
  );
  writeFileSync(join(dir, 'bin/gh'), '#!/bin/bash\necho release >> "$TRACE"\n', { mode: 0o755 });
  const trace = join(dir, 'trace');
  writeFileSync(trace, '');
  try {
    const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', loop], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, RUNNER_TEMP: dir, TRACE: trace, FAIL: fail, PUBLISHED: published },
    });
    return { status: result.status, trace: readFileSync(trace, 'utf8').trim().split('\n'), stderr: result.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

it.each(['sbom', 'notes'])('does not publish when preparing %s fails', (stage) => {
  const result = replay(stage);
  expect(result.status).toBe(1);
  expect(result.trace).not.toContain('publish');
  expect(result.trace).not.toContain('release');
});

it('finishes a matching published package and continues to the next release', () => {
  const result = replay('', 'sha512-local');
  expect(result.status, result.stderr).toBe(0);
  expect(result.trace.filter((entry) => entry === 'release')).toHaveLength(2);
});

it.each(['sha512-different', 'missing', ''])('does not release a failed publish with registry integrity %s', (integrity) => {
  const result = replay('publish', integrity);
  expect(result.status).toBe(1);
  expect(result.trace).not.toContain('release');
});

it('publishes and releases both new packages', () => {
  const result = replay('');
  expect(result.status, result.stderr).toBe(0);
  expect(result.trace.filter((entry) => entry === 'publish')).toHaveLength(2);
  expect(result.trace.filter((entry) => entry === 'release')).toHaveLength(2);
});
