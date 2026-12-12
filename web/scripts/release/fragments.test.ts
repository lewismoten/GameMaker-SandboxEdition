// Fragments coexist with legacy notes and remain target-scoped through a release cut.
import { execFileSync, spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cutRelease, extractSection, hasNoChanges } from '../../../scripts/release/changelog.mjs';
import { consumeFragments, pendingNotes, readFragments, withPendingNotes } from './fragments';

import { commitsSince, lastTag, TARGETS } from './git';

const roots: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
const setup = () => {
  const root = mkdtempSync(join(tmpdir(), 'release-fragments-'));
  roots.push(root);
  for (const target of ['engine', 'pages']) mkdirSync(join(root, 'changes/unreleased', target), { recursive: true });
  return root;
};
const add = (root: string, target: string, name: string, text: string) => writeFileSync(join(root, 'changes/unreleased', target, `${name}.md`), text);
const legacy =
  '# Changelog\n\n## [Unreleased]\n\nSummary.\n\n### Fixed\n\n- Legacy fix.\n\n### Security\n\n- Legacy security.\n\n## [1.0.0] - 2026-01-01\n\nOld notes.\n';

describe('release fragments', () => {
  it('sorts by filename and collects only the requested target', () => {
    const root = setup();
    add(root, 'engine', 'z', '### Fixed\n\n- Last.\n');
    add(root, 'engine', 'a', '### Fixed\n\n- First.\n');
    add(root, 'pages', 'other', '### Added\n\n- Site.\n');
    expect(readFragments(root, 'engine').map((f) => f.text)).toEqual(['### Fixed\n\n- First.', '### Fixed\n\n- Last.']);
    expect(readFragments(root, 'tools')).toEqual([]);
  });
  it('accepts fragments as pending changes while keeping legacy sections and history', () => {
    const fragments = [{ text: '### Added\n\n- New thing.' }, { text: '### Fixed\n\n- New fix with $& and $1.' }];
    const merged = withPendingNotes(legacy, fragments);
    expect(extractSection(merged, '1.0.0')).toBe('Old notes.');
    const pending = pendingNotes(legacy, fragments);
    expect(pending).toContain('Summary.');
    expect(pending.indexOf('- New fix')).toBeLessThan(pending.indexOf('### Security'));
    expect(pending).toContain('- Legacy fix.');
    expect(pending).toContain('- New fix with $& and $1.');
    expect(pending.match(/### Fixed/g)).toHaveLength(1);
    const empty = '# Changelog\n\n## [Unreleased]\n';
    expect(hasNoChanges(pendingNotes(empty, fragments))).toBe(false);
    const cut = cutRelease(withPendingNotes(empty, fragments), { version: '1.0.0', date: '2026-11-06', prefix: 'engine' });
    expect(extractSection(cut, 'Unreleased')).toBe('');
    expect(extractSection(cut, '1.0.0')).toContain('- New thing.');
    expect(withPendingNotes(legacy, [])).toBe(legacy);
  });
  it.each([
    ['CRLF', '\r\n'],
    ['bare CR', '\r'],
  ])('normalizes %s line endings in a single-bullet fragment', (_, eol) => {
    const root = setup();
    add(root, 'engine', 'fix', ['### Fixed', '', '- One fix.', ''].join(eol));
    expect(readFragments(root, 'engine').map((f) => f.text)).toEqual(['### Fixed\n\n- One fix.']);
  });
  it('keeps a bare CR inside a bullet on one line in the release notes', () => {
    const root = setup();
    add(root, 'engine', 'fix', '### Fixed\n\n- First.\r- Second.');
    const fragments = readFragments(root, 'engine');
    expect(pendingNotes('# Changelog\n\n## [Unreleased]\n', fragments)).toBe('### Fixed\n\n- First. - Second.');
  });
  it('folds a long run of bare CRs without a heading into the bullet', () => {
    const root = setup();
    const breaks = '\r'.repeat(50000);
    add(root, 'engine', 'fix', `### Fixed\n\n- Before${breaks}after.`);
    expect(readFragments(root, 'engine').map((f) => f.text)).toEqual([`### Fixed\n\n- Before${' '.repeat(breaks.length)}after.`]);
  });
  it('folds hashes without a heading delimiter into the bullet', () => {
    const root = setup();
    add(root, 'engine', 'fix', '### Fixed\n\n- Some text\r###foo.');
    expect(readFragments(root, 'engine').map((f) => f.text)).toEqual(['### Fixed\n\n- Some text ###foo.']);
  });
  it.each([
    ['LF then bare CR', '### Fixed\n\n- One.\r\r### Added\r\r- Two.\n'],
    ['CRLF then bare CR', '### Fixed\r\n\r\n- One.\r### Added\r- Two.\r\n'],
    ['tab-delimited heading', '### Fixed\n\n- One.\r###\tAdded\r\r- Two.'],
  ])('rejects a second category hidden behind a bare CR (%s)', (_, text) => {
    const root = setup();
    add(root, 'engine', 'bad', text);
    expect(() => readFragments(root, 'engine')).toThrow('a bare CR in the bullet starts another ### category; use one category per fragment.');
  });
  describe.each([
    ['LF', '\n'],
    ['CRLF', '\r\n'],
    ['CR', '\r'],
  ])('%s fragment line endings', (_, eol) => {
    it.each([
      { shape: 'two bullets', lines: ['### Fixed', '', '- One.', '- Two.', ''] },
      { shape: 'two categories', lines: ['### Fixed', '', '- One.', '', '### Added', '', '- Two.', ''] },
    ])('rejects $shape', ({ lines }) => {
      const root = setup();
      add(root, 'engine', 'bad', lines.join(eol));
      expect(() => readFragments(root, 'engine')).toThrow('expected one ### category, a blank line and one bullet.');
    });
  });
  it('rejects malformed fragments and leaves files alone on an unsuccessful cut', () => {
    const root = setup();
    add(root, 'engine', 'bad', 'A summary with no category.');
    expect(() => readFragments(root, 'engine')).toThrow(/expected/);
    add(root, 'engine', 'bad', '### Fixed\n- Missing blank line.');
    expect(() => readFragments(root, 'engine')).toThrow(/expected/);
    add(root, 'engine', 'bad', '### Fixed\n\n- Valid.\n');
    const fragments = readFragments(root, 'engine');
    expect(() => cutRelease(withPendingNotes(legacy, fragments), { version: 'bad', date: 'd', prefix: 'engine' })).toThrow();
    expect(readFileSync(fragments[0].path, 'utf8')).toContain('- Valid.');
    expect(() => pendingNotes('# No heading', fragments)).toThrow(/Missing/);
  });
  it('consumes exactly the fragments collected for a successful release', () => {
    const root = setup();
    add(root, 'engine', 'fix', '### Fixed\n\n- Engine.\n');
    add(root, 'pages', 'fix', '### Fixed\n\n- Site.\n');
    const fragments = readFragments(root, 'engine');
    const out = cutRelease(withPendingNotes(legacy, fragments), { version: '1.1.0', date: '2026-11-06', prefix: 'engine' });
    expect(extractSection(out, '1.1.0')).toContain('- Engine.');
    consumeFragments(fragments);
    expect(existsSync(fragments[0].path)).toBe(false);
    expect(readFragments(root, 'pages')).toHaveLength(1);
    expect(readFragments(root, 'engine')).toEqual([]);
  });
});

function releaseRepo() {
  // Isolate every Git probe, including those in the release checker subprocess.
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('GIT_')) vi.stubEnv(key, undefined);
  }
  const root = setup();
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '--quiet');
  writeFileSync(join(root, 'CHANGELOG.md'), legacy);
  const dependencies: Record<string, string> = {};
  const packages: Record<string, { version: string }> = {};
  for (const target of ['engine', 'archives', 'tools']) {
    const dir = join(root, 'web/packages', target);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'CHANGELOG.md'), legacy);
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: target, version: '1.1.0' }));
    dependencies[target] = '1.1.0';
    packages[`web/packages/${target}`] = { version: '1.1.0' };
  }
  writeFileSync(join(root, 'web/package.json'), JSON.stringify({ dependencies }));
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify({ packages: { web: { dependencies }, ...packages } }));
  mkdirSync(join(root, 'web/src/credits'), { recursive: true });
  writeFileSync(
    join(root, 'web/src/credits/deps.json'),
    JSON.stringify({ deps: Object.entries(dependencies).map(([name, version]) => ({ name, version, direct: true })) }),
  );
  git('add', '.');
  git('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Release fixture');
  git('tag', 'engine-v1.1.0');
  return root;
}

it('uses the fixture repository when the caller sets GIT_DIR', () => {
  const bogus = join(setup(), 'bogus.git');
  vi.stubEnv('GIT_DIR', bogus);
  const root = releaseRepo();
  expect(existsSync(join(root, '.git', 'HEAD'))).toBe(true);
  expect(lastTag(root, TARGETS.engine)).toBe('engine-v1.1.0');
  expect(existsSync(bogus)).toBe(false);
});

function check(root: string) {
  return spawnSync(process.execPath, [require.resolve('vite-node/vite-node.mjs'), join(__dirname, 'check.ts')], { cwd: root, encoding: 'utf8' });
}

it('reports stale web pins, lock entries and credits after a package release cut', () => {
  const root = releaseRepo();
  const cut = spawnSync(process.execPath, [require.resolve('vite-node/vite-node.mjs'), join(__dirname, 'cut.ts'), 'engine', '1.2.0'], {
    cwd: root,
    encoding: 'utf8',
  });
  expect(cut.status, cut.stderr).toBe(0);

  const result = check(root);
  expect(result.status, result.stderr).toBe(1);
  for (const entry of ['web/package.json', 'package-lock.json (web)', 'package-lock.json (web/packages/engine)', 'web/src/credits/deps.json']) {
    expect(result.stdout).toContain(`FAIL engine: ${entry} lists 1.1.0, expected 1.2.0`);
  }
  expect(result.stdout).toContain('ok   archives');
  expect(result.stdout).toContain('ok   tools');
});

it('reports a malformed pages fragment and checks the remaining targets', () => {
  const root = releaseRepo();
  add(root, 'pages', 'bad', '### Fixd\n\n- Typo.');
  add(root, 'pages', 'second', 'Missing heading.');
  writeFileSync(join(root, 'changes/unreleased/pages/note.markdown'), '### Fixed\n\n- Valid content.');
  for (const name of ['.keep', '.gitkeep']) writeFileSync(join(root, 'changes/unreleased/engine', name), '');
  writeFileSync(join(root, 'web/packages/engine/CHANGELOG.md'), legacy.replace('1.0.0', '1.1.0'));
  const malformed = check(root);
  expect(malformed.status, malformed.stderr).toBe(1);
  expect(malformed.stdout).toContain(`FAIL pages: ${join(root, 'changes/unreleased/pages/bad.md')}: expected one ### category, a blank line and one bullet.`);
  expect(malformed.stdout).toContain(`FAIL pages: ${join(root, 'changes/unreleased/pages/second.md')}: expected one`);
  expect(malformed.stdout).toContain(`FAIL pages: ${join(root, 'changes/unreleased/pages/note.markdown')}: expected a .md fragment file.`);
  expect(malformed.stdout).toContain('ok   engine');

  expect(malformed.stdout).toContain('ok   archives');
  expect(malformed.stdout).toContain('ok   tools');
});

it('fails when the latest tag is ahead of the changelog even after the manifest advances', () => {
  const root = releaseRepo();
  writeFileSync(join(root, 'web/packages/engine/package.json'), '{"name":"engine","version":"1.2.0"}');
  const missingRelease = check(root);
  expect(missingRelease.status, missingRelease.stderr).toBe(1);
  expect(missingRelease.stdout).toContain('FAIL engine: 1.1.0 is tagged but the changelog stops at 1.0.0');
});

it('requires a note for a source change when the newest release tag is on a side branch', () => {
  const root = releaseRepo();
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', ...args], { cwd: root });
  git('switch', '-qc', 'release');
  git('commit', '--allow-empty', '-qm', 'Tag release');
  git('tag', 'engine-v1.2.0');
  git('switch', '-q', '-');
  const dir = join(root, 'web/packages/engine');
  writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## [Unreleased]\n\n## [1.2.0] - 2026-01-02\n\nReleased.\n');
  writeFileSync(join(dir, 'package.json'), '{"name":"engine","version":"1.2.0"}');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/index.ts'), 'export const version = 2;\n');
  git('add', '.');
  git('commit', '-qm', 'Change engine source');
  const result = check(root);
  expect(result.status, result.stderr).toBe(1);
  expect(result.stdout).toContain('FAIL engine: 1 commits since engine-v1.2.0, but Unreleased and fragments list nothing');
});

it('ignores hidden files before checking extension or content', () => {
  const root = setup();
  for (const name of ['.DS_Store', '.note.md.swp', '.draft.md']) writeFileSync(join(root, 'changes/unreleased/pages', name), 'metadata');
  expect(readFragments(root, 'pages')).toEqual([]);
});

it('rejects a note in a misspelled target folder', () => {
  const root = releaseRepo();
  mkdirSync(join(root, 'changes/unreleased/page'));
  add(root, 'page', 'fix', '### Fixed\n\n- Site.');
  const result = check(root);
  expect(result.status).toBe(1);
  expect(result.stdout).toContain(`FAIL fragments: unknown target folder ${join(root, 'changes/unreleased/page')}`);
});

it.each(['note.MD', 'note.markdown'])('rejects the visible filename %s', (name) => {
  const root = setup();
  writeFileSync(join(root, 'changes/unreleased/pages', name), '### Fixed\n\n- Site.');
  expect(() => readFragments(root, 'pages')).toThrow(`${name}: expected a .md fragment file.`);
});

it('selects the final release ahead of its release candidate', () => {
  const root = releaseRepo();
  execFileSync('git', ['tag', 'engine-v1.1.0-rc.1'], { cwd: root });
  expect(lastTag(root, TARGETS.engine)).toBe('engine-v1.1.0');
});

it('reads HEAD history when the tag belongs to an unrelated history', () => {
  const root = releaseRepo();
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('switch', '--orphan', 'unrelated');
  git('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', 'Independent history');
  expect(commitsSince(root, TARGETS.pages, 'engine-v1.1.0').map((c) => c.subject)).toEqual(['Independent history']);
});
