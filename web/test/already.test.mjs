// Tests for scripts/already.mjs (npm run already): ranking (more of the words wins, then the newer date) and its
// privacy boundary (tracked code only with --code; the research folder must resolve to a trusted one).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseArgs, rankCommits, rankFiles, researchDir, scoreNote, searchWords } from '../../scripts/already.mjs';

const script = fileURLToPath(new URL('../../scripts/already.mjs', import.meta.url));

describe('already', () => {
  it('keeps words of 3+ characters, lowercased, once each', () => {
    expect(searchWords(['Same-Bytes', 'is', 'same'])).toEqual(['same-bytes', 'same']);
  });

  it('ranks a commit that matches more words first, then the newer one', () => {
    const a = { hash: 'a', date: '2026-11-01', subject: 'one' };
    const b = { hash: 'b', date: '2026-11-03', subject: 'two' };
    const c = { hash: 'c', date: '2026-11-02', subject: 'three' };
    const ranked = rankCommits({ x: [a, b], y: [a, c] });
    expect(ranked.map((r) => r.hash)).toEqual(['a', 'b', 'c']);
    expect(ranked[0].words).toEqual(['x', 'y']);
  });

  it('ranks files by distinct words, then lines', () => {
    const ranked = rankFiles({ x: { 'p.ts': [1], 'q.ts': [1, 2, 3, 4, 5, 6, 7, 8, 9] }, y: { 'p.ts': [1] } });
    expect(ranked.map((r) => r.file)).toEqual(['p.ts', 'q.ts']);
    expect(ranked[0].lines).toBe(1); // the same line for both words counts once
  });

  it('counts two words on one line as one line', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'already-'));
    const git = (...args) => execFileSync('git', args, { cwd });
    try {
      git('init', '-q');
      writeFileSync(join(cwd, 'both.txt'), 'cat dog\n');
      writeFileSync(join(cwd, 'one.txt'), 'cat cat\n');
      git('add', 'both.txt', 'one.txt');
      git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Fixture');
      git('update-ref', 'refs/remotes/origin/develop', 'HEAD');
      const output = execFileSync(process.execPath, [script, '--code', 'cat', 'dog'], { cwd, encoding: 'utf8' });
      expect(output).toContain('both.txt [2/2, 1 line]');
      expect(output).toContain('one.txt [1/2, 1 line]');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it('reads research notes past a dangling symlink and skips node_modules', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'already-'));
    const git = (...args) => execFileSync('git', args, { cwd });
    try {
      git('init', '-q');
      writeFileSync(join(cwd, 'x.txt'), 'x\n');
      git('add', 'x.txt');
      git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Fixture');
      git('update-ref', 'refs/remotes/origin/develop', 'HEAD');
      const research = join(cwd, '.for-lewis', 'research');
      mkdirSync(join(research, 'proto', 'copied', 'node_modules', 'pkg'), { recursive: true });
      writeFileSync(join(research, 'proto', 'zebra-notes.md'), '# Zebra notes\n');
      writeFileSync(join(research, 'proto', 'copied', 'node_modules', 'pkg', 'zebra.md'), '# Zebra package\n');
      symlinkSync(join(cwd, 'missing'), join(research, 'proto', 'node_modules'));
      const output = execFileSync(process.execPath, [script, 'zebra'], { cwd, encoding: 'utf8' });
      expect(output).toContain('proto/zebra-notes.md - Zebra notes');
      expect(output).not.toContain('Zebra package');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it('searches tracked code only with --code', () => {
    expect(parseArgs(['cat', 'dog'])).toEqual({ code: false, words: ['cat', 'dog'] });
    expect(parseArgs(['--code', 'cat'])).toEqual({ code: true, words: ['cat'] });
    const cwd = mkdtempSync(join(tmpdir(), 'already-'));
    const git = (...args) => execFileSync('git', args, { cwd });
    try {
      git('init', '-q');
      writeFileSync(join(cwd, 'x.txt'), 'x\n');
      git('add', 'x.txt');
      git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Fixture');
      git('update-ref', 'refs/remotes/origin/develop', 'HEAD');
      writeFileSync(join(cwd, 'staged-secret.txt'), 'walrus\n'); // staged, never committed
      git('add', 'staged-secret.txt');
      const plain = execFileSync(process.execPath, [script, 'walrus'], { cwd, encoding: 'utf8' });
      expect(plain).not.toContain('Code (tracked files)');
      expect(plain).not.toContain('staged-secret');
      const withCode = execFileSync(process.execPath, [script, '--code', 'walrus'], { cwd, encoding: 'utf8' });
      expect(withCode).toContain('staged-secret.txt [1/1, 1 line]');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it('refuses a research folder that links elsewhere, but follows a .for-lewis linked to the shared folder', () => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'already-')));
    try {
      const main = join(base, 'main');
      const shared = join(main, '.for-lewis');
      mkdirSync(join(shared, 'research'), { recursive: true });
      mkdirSync(join(shared, 'tasks'), { recursive: true });
      writeFileSync(join(shared, 'tasks', 'sibling.md'), '# Sibling task\n');
      // A worktree whose .for-lewis is a link to the shared folder: allowed.
      const linked = join(base, 'linked');
      mkdirSync(linked);
      symlinkSync(shared, join(linked, '.for-lewis'));
      expect(researchDir(linked, main)).toBe(join(linked, '.for-lewis', 'research'));
      // A worktree whose own research folder links to the shared tasks folder: refused.
      const redirected = join(base, 'redirected');
      mkdirSync(join(redirected, '.for-lewis'), { recursive: true });
      symlinkSync(join(shared, 'tasks'), join(redirected, '.for-lewis', 'research'));
      expect(researchDir(redirected, main)).toBeNull();
      // A worktree whose .for-lewis links somewhere other than the shared folder: refused.
      const other = join(base, 'other', '.for-lewis');
      mkdirSync(join(other, 'research'), { recursive: true });
      const stray = join(base, 'stray');
      mkdirSync(stray);
      symlinkSync(other, join(stray, '.for-lewis'));
      expect(researchDir(stray, main)).toBeNull();
      // The main checkout's research folder that links elsewhere: refused.
      rmSync(join(shared, 'research'), { recursive: true });
      symlinkSync(join(shared, 'tasks'), join(shared, 'research'));
      expect(researchDir(main, main)).toBeNull();
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('prints no notes from a redirected research folder', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'already-'));
    const git = (...args) => execFileSync('git', args, { cwd });
    try {
      git('init', '-q');
      writeFileSync(join(cwd, 'x.txt'), 'x\n');
      git('add', 'x.txt');
      git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Fixture');
      git('update-ref', 'refs/remotes/origin/develop', 'HEAD');
      mkdirSync(join(cwd, '.for-lewis', 'tasks'), { recursive: true });
      writeFileSync(join(cwd, '.for-lewis', 'tasks', 'zebra-plan.md'), '# Zebra plan\n');
      symlinkSync(join(cwd, '.for-lewis', 'tasks'), join(cwd, '.for-lewis', 'research'));
      const output = execFileSync(process.execPath, [script, 'zebra'], { cwd, encoding: 'utf8' });
      expect(output).not.toContain('Zebra plan');
      expect(output).toContain('skipped: the research folder resolves outside');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it('scores a note by path and title above a heading, and by distinct words', () => {
    const note = (path, title, headings = []) => ({ path, title, headings });
    const words = ['perf', 'budget'];
    const a = scoreNote(note('perf/budget.md', 'Budget'), words);
    const b = scoreNote(note('x.md', 'Other', ['Perf notes']), words);
    expect(a).toBeGreaterThan(b);
    expect(scoreNote(note('x.md', 'Nothing'), words)).toBe(0);
  });
});
