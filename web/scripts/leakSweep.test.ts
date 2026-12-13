// Run the privacy sweep only on a temporary tracked fixture, never the developer's private patterns.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

function sweep(root: string, dist: string, patterns: string, path = process.env.PATH) {
  return spawnSync('bash', [fileURLToPath(new URL('./leakSweep.sh', import.meta.url)), dist, 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 10000,
    env: { ...process.env, PATH: path, HOME: join(root, 'FixturePrivateHome'), GM_LEAK_PATTERNS: patterns },
  });
}

function fixture(term: string, check: (dist: string, run: (build?: string, cwd?: string) => ReturnType<typeof sweep>) => void) {
  const root = mkdtempSync(join(tmpdir(), 'leak-sweep-'));
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    expect(git('init', '--quiet').status).toBe(0);
    mkdirSync(join(root, 'games/hidden-fixture'), { recursive: true });
    writeFileSync(join(root, 'games/hidden-fixture/about.json'), '{"secret": true, "title": "Hidden Fixture"}');
    writeFileSync(join(root, `${term}.txt`), term);
    expect(git('add', '.').status).toBe(0);
    const patterns = join(root, 'patterns.local');
    writeFileSync(patterns, `${term}\nAbsentPrivateTerm\n`);
    const dist = join(root, `${term}-dist`);
    mkdirSync(dist);
    check(dist, (build = dist, cwd = root) => sweep(cwd, build, patterns));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

it('rejects an unavailable build folder', () => {
  fixture('FixturePrivateSurname', (dist, run) => {
    const result = run(join(dist, 'missing'));
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/build folder/i);
  });
});

it("scans a build folder relative to the caller's directory", () => {
  fixture('FixturePrivateSurname', (dist, run) => {
    mkdirSync(join(dist, 'build output'));
    writeFileSync(join(dist, 'build output/index.html'), 'FixturePrivateSurname');
    const result = run('build output', dist);
    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain('index.html');
  });
});

it.each(['FixturePrivateSurname', 'FixturePrivate#Surname'])('redacts %s and matching paths while preserving build exit codes', (term) => {
  fixture(term, (dist, run) => {
    const clean = run();
    expect(clean.status, clean.stderr).toBe(0);
    writeFileSync(join(dist, `${term}.txt`), term);
    const hit = run();
    expect(hit.status, hit.stderr).toBe(1);
    for (const result of [clean, hit]) {
      const output = result.stdout + result.stderr;
      for (const privateText of [term, 'AbsentPrivateTerm', 'FixturePrivateHome']) expect(output).not.toContain(privateText);
      expect(output).toMatch(/pattern \d+/);
    }
    expect(hit.stdout).toContain('<private>');
  });
});

it('accepts version strings with invalid octets and fails on a private IPv4 address', () => {
  fixture('FixturePrivateSurname', (dist, run) => {
    const file = join(dist, 'address.txt');
    writeFileSync(file, 'version 10.999.999.999 and 192.168.1.256');
    expect(run().status).toBe(0);
    writeFileSync(file, 'connect to 10.0.255.1:8080');
    expect(run().status).toBe(1);
  });
});

it.each([
  '100.127.0.1',
  '169.254.1.2',
  'http://127.0.0.1:8787',
  'fe80::1',
  'PC.TAIL.TS.NET',
  '/Users/synthetic/project',
  'user@example.com.evil.org',
  'UPPER@FOREIGN.INVALID',
  "o'wordsmith@dict.sandbox-u.edu",
  'other@dict.sandbox-u.edu',
  'wordsmith@dict.sandbox-u.edu.evil.org',
])('rejects a build containing %s', (value) => {
  fixture('FixturePrivateSurname', (dist, run) => {
    writeFileSync(join(dist, 'test.txt'), value);
    expect(run().status).toBe(1);
  });
});
it.each([
  ['private key header', 'BEGIN PRIVATE KEY'],
  ['AWS access key ID', 'AKIA' + '0'.repeat(16)],
])('flags %s markers in a generated build', (_name, marker) => {
  fixture('FixturePrivateSurname', (dist, run) => {
    writeFileSync(join(dist, 'index.html'), marker);
    const result = run();
    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain('index.html');
    expect(result.stdout + result.stderr).not.toContain(marker);
  });
});

it('scans the phone book chunk and accepts SVG coordinates and known domains', () => {
  fixture('FixturePrivateSurname', (dist, run) => {
    const file = join(dist, 'phoneBook-test.js');
    writeFileSync(
      file,
      'M10.5.3.2l1 Windows NT 10.0.19041.1 chrome 110.0.0.0 / 10.15.7.1 sandbox@sandbox.pgh.pa.us git@github.com wordsmith@dict.sandbox-u.edu',
    );
    expect(run().status).toBe(0);
    writeFileSync(file, 'fetch("/.for-lewis/file")');
    expect(run().status).toBe(1);
  });
});
it('scans downloads.html for secret game names', () => {
  fixture('FixturePrivateSurname', (dist, run) => {
    writeFileSync(join(dist, 'downloads.html'), '<li>Hidden Fixture</li>');
    const result = run();
    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain('downloads.html');
  });
});
it('lets only the egg bundle name secret ids; privacy markers there still fail', () => {
  fixture('FixturePrivateSurname', (dist, run) => {
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'assets/bonus-abc.js'), 'hidden-fixture');
    expect(run().status).toBe(0);
    writeFileSync(join(dist, 'assets/bonus-abc.js'), 'fetch("/.for-lewis/file")');
    expect(run().status).toBe(1);
    writeFileSync(join(dist, 'assets/bonus-abc.js'), 'sk-' + 'a'.repeat(24));
    expect(run().status).toBe(1);
    writeFileSync(join(dist, 'assets/bonus-abc.js'), '');
    mkdirSync(join(dist, 'other'));
    writeFileSync(join(dist, 'other/bonus-x.js'), 'hidden-fixture');
    expect(run().status).toBe(1);
  });
}, 30_000); // four sweeps in child processes
it('handles comments, CRLF, invalid patterns and missing explicit files', () => {
  fixture('FixturePrivateSurname', (dist, run) => {
    const patterns = join(dist, '../patterns.local');
    writeFileSync(patterns, ' # ignored\r\n  \r\n  HiddenValue \r\n');
    writeFileSync(join(dist, 'test.txt'), 'HiddenValue');
    expect(run().status).toBe(1);
    writeFileSync(patterns, '# ignored\n-first-rule\n(InvalidRuleCanary');
    const invalid = run();
    expect(invalid.status).toBe(2);
    expect(invalid.stderr).toMatch(/extra pattern 2/i);
    expect(invalid.stdout + invalid.stderr).not.toContain('InvalidRuleCanary');
    rmSync(patterns);
    expect(run().status).toBe(2);
    mkdirSync(patterns);
    expect(run().status).toBe(2);
  });
});

it('reports the numbered build rule when grep fails during its scan', () => {
  fixture('FixturePrivateSurname', (dist) => {
    const root = dirname(dist);
    const bin = join(root, 'bin');
    mkdirSync(bin);
    // Simulate a read error when grep reaches the fixture build.
    const grep = ['#!/bin/sh', 'for arg do', '  case "$arg" in /*-dist) exit 2;; esac', 'done', 'PATH="${PATH#*:}" exec grep "$@"'].join('\n');
    writeFileSync(join(bin, 'grep'), grep, { mode: 0o755 });
    const result = sweep(root, dist, join(root, 'patterns.local'), bin + ':' + process.env.PATH);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/pattern 1\b/i);
  });
});
