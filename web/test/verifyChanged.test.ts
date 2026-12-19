// Exercise the verifier's Git selection while recording its check commands.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let root: string;
function write(path: string, content: string) {
  const file = join(root, path);
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, content);
}
function git(...args: string[]) {
  execFileSync('git', args, { cwd: root });
}
function runVerify(base = 'HEAD') {
  return spawnSync(process.execPath, ['scripts/verify-changed.mjs', '--base', base], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: join(root, 'bin') + ':' + process.env.PATH },
  });
}
function verify(base = 'HEAD') {
  const result = runVerify(base);
  expect(result.status, result.stdout + result.stderr).toBe(0);
  return result.stdout;
}
beforeEach(() => {
  const scratch = resolve('../.tmp');
  mkdirSync(scratch, { recursive: true });
  root = mkdtempSync(join(scratch, 'verify-'));
  mkdirSync(join(root, 'scripts'));
  copyFileSync('../scripts/verify-changed.mjs', join(root, 'scripts/verify-changed.mjs'));
  mkdirSync(join(root, 'web/test'), { recursive: true });
  write('web/test/slowTests.json', JSON.stringify({ files: {}, tests: {} }));
  for (const cmd of ['npm', 'npx']) {
    write('bin/' + cmd, '#!/bin/sh\nexit 0\n');
    chmodSync(join(root, 'bin', cmd), 0o755);
  }
  git('init', '-q');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
function baseline() {
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
}
it('runs the desk README reader for a README-only change', () => {
  const reader = 'src/manual/magazine/sections/spring93/hintLineFacts.test.ts';
  write('web/src/desk/README.md', 'original');
  write('web/' + reader, readFileSync(reader, 'utf8'));
  write('web/test/unrelated.test.ts', "readFileSync('src/other/README.md')");
  baseline();
  write('web/src/desk/README.md', 'changed');
  const output = verify();
  expect(output).toContain(reader);
  expect(output).not.toContain('unrelated.test.ts');
});

it.each([
  ['web/packages/tools/src/unused.ts', 'release:check: npm run release:check'],
  ['games/sample/src/unused.ts', 'check:games -- --game sample --quick'],
  ['web/src/editor/check/walk/unused.ts', 'not run: npm run check:steady (from web/)'],
])('classifies deletion of %s without formatting or linting it', (path, expected) => {
  write(path, '');
  baseline();
  git('rm', path);
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'delete fixture');
  const output = verify('HEAD^');
  expect(output).toContain(expected);
  expect(output).toMatch(/prettier\s+skip/);
  expect(output).toMatch(/eslint\s+skip/);
});

it('exits cleanly without running checks when nothing changed', () => {
  write('web/src/a.ts', 'export {};');
  baseline();
  const output = verify();
  expect(output).toContain('0 changed file(s)');
  expect(output).toContain('nothing changed');
  expect(output).not.toContain('== tsc');
});

it('checks a staged edit even when the working tree matches HEAD', () => {
  write('web/src/a.ts', 'export {};');
  baseline();
  write('web/src/a.ts', 'export const staged = true;');
  git('add', 'web/src/a.ts');
  write('web/src/a.ts', 'export {};');
  const output = verify();
  expect(output).toContain('1 changed file(s)');
  expect(output).toContain('== tsc');
  expect(output).toContain('== vitest:');
  expect(output).not.toContain('check:steady');
});

it('checks a tracked regular file changed into a symlink', () => {
  write('web/src/a.ts', 'export {};');
  write('web/src/target.ts', 'export {};');
  baseline();
  rmSync(join(root, 'web/src/a.ts'));
  symlinkSync('target.ts', join(root, 'web/src/a.ts'));
  const output = verify();
  expect(output).toContain('1 changed file(s)');
  expect(output).toContain('== tsc');
  expect(output).toContain('== vitest:');
});

it('keeps committed changes when an unstaged edit restores the base content', () => {
  write('web/src/a.ts', 'export {};');
  baseline();
  write('web/src/a.ts', 'export const committed = true;');
  baseline();
  write('web/src/a.ts', 'export {};');
  const output = verify('HEAD^');
  expect(output).toContain('1 changed file(s)');
  expect(output).toContain('== tsc');
});

it('keeps whitespace and newlines in untracked Git paths', () => {
  write('web/src/a.ts', 'export {};');
  baseline();
  const path = 'web/src/ space\nand-tab\t.ts';
  write(path, 'export {};');
  const output = verify();
  expect(output).toContain('1 changed file(s)');
  expect(output).toContain(path);
  expect(output).toContain('== tsc');
});

it.each(['report.md', 'Report.md', 'REPORT.MD'])('runs the root notes guard for %s', (name) => {
  write('web/src/a.ts', 'export {};');
  write('web/test/repoRootNotes.test.ts', readFileSync('test/repoRootNotes.test.ts', 'utf8'));
  write('web/vitest.config.mjs', 'export default { test: { include: ["test/**/*.test.ts"] } };');
  // Other checks stay stubbed, but the selected guard runs with the real Vitest runner.
  write(
    'bin/npx',
    `#!${process.execPath}
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
if (args.includes('test/repoRootNotes.test.ts')) {
  const result = spawnSync(process.execPath, [${JSON.stringify(resolve('../node_modules/vitest/vitest.mjs'))}, ...args.slice(1)], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
`,
  );
  baseline();
  write(name, 'Agent run notes.');
  git('add', name);
  const result = runVerify();
  expect(result.stdout).toContain('== vitest (reads):');
  expect(result.stdout).toContain('test/repoRootNotes.test.ts');
  expect(result.stdout + result.stderr).toContain('tracks no REPORT.md');
  expect(result.stdout + result.stderr).toContain('AssertionError');
  expect(result.stdout).toContain('verify:changed: FAILED');
  expect(result.status).toBe(1);
});

it('requires fresh timings when a whole-file exclusion gains a test', () => {
  const file = 'test/whole.test.ts';
  const original = "import { it } from 'vitest';\nit.each([1, 2])('measured %i', () => {});\n";
  write('web/' + file, original);
  write('web/test/slowTests.json', JSON.stringify({ files: { [file]: 2 }, tests: {} }));
  write('.gitignore', 'node_modules/\n');
  write('web/vitest.config.mjs', 'export default {};');
  write(
    'bin/npx',
    `#!${process.execPath}
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
if (args[0] === 'vitest') process.exit(spawnSync(process.execPath, [${JSON.stringify(resolve('../node_modules/vitest/vitest.mjs'))}, ...args.slice(1)], { stdio: 'inherit' }).status ?? 1);
`,
  );
  baseline();
  write('web/' + file, original + "it('new fast case', () => {});\n");
  const result = runVerify();
  expect(result.stdout + result.stderr).toContain(file + ': recorded 2, collected 3');
  expect(result.stdout).toContain('rerun npm run test:slow-list');
  expect(result.status).toBe(1);
  write('web/' + file, original + '// Same cases.\n');
  expect(verify()).toContain('verify:changed: ok');
}, 30_000);
