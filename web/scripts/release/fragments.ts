// Target-specific release fragments, sorted by filename and combined with legacy Unreleased notes.
import { existsSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { sectionBounds } from '../../../scripts/release/changelog.mjs';

import { TARGETS } from './git';

const sections = ['Added', 'Changed', 'Fixed', 'Removed', 'Security'];

// Look for a heading after a bare CR without rescanning long whitespace runs.
function hasFoldedHeading(bullet: string): boolean {
  let afterCR = false;
  for (let i = 0; i < bullet.length; i++) {
    const char = bullet[i];
    if (char === '\r') afterCR = true;
    else if (afterCR && char !== ' ' && char !== '\t') {
      if (bullet.startsWith('### ', i) || bullet.startsWith('###\t', i)) return true;
      afterCR = false;
    }
  }
  return false;
}

export function unknownTargetFolders(root: string): string[] {
  const dir = join(root, 'changes/unreleased');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !Object.keys(TARGETS).includes(entry.name))
    .map((entry) => join(dir, entry.name));
}

export function readFragments(root: string, target: string): { path: string; text: string }[] {
  const dir = join(root, 'changes/unreleased', target);
  if (!existsSync(dir)) return [];
  const fragments = [];
  const problems = [];
  for (const name of readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name);
    if (!name.endsWith('.md')) {
      problems.push(`${path}: expected a .md fragment file.`);
      continue;
    }
    let foldedHeading = false;
    const text = readFileSync(path, 'utf8')
      .replace(/\r\n/g, '\n')
      // Only a bullet introduced by LF can contain a bare CR as a word break, but never a new category.
      .replace(/\n- [^\n]*/, (bullet) => {
        foldedHeading = hasFoldedHeading(bullet);
        return bullet.replace(/\r/g, ' ');
      })
      .replace(/\r/g, '\n')
      .trim();
    if (foldedHeading) problems.push(`${path}: a bare CR in the bullet starts another ### category; use one category per fragment.`);
    else if (!/^### (Added|Changed|Fixed|Removed|Security)\n\n- [^\n]+$/.test(text))
      problems.push(`${path}: expected one ### category, a blank line and one bullet.`);
    else fragments.push({ path, text });
  }
  if (problems.length) throw new Error(problems.join('\n'));
  return fragments;
}

/** Preserve legacy summaries and bullets; append fragments in category and filename order. */
function collectPendingNotes(text: string, fragments: { text: string }[]) {
  const changelogLines = text.split(/\r\n|[\r\n]/);
  const bounds = sectionBounds(changelogLines, 'Unreleased');
  if (!bounds) throw new Error('Missing ## [Unreleased] heading.');
  let out = changelogLines.slice(bounds.start, bounds.end).join('\n').trim();
  for (const section of sections) {
    const bullets = fragments.filter((f) => f.text.startsWith(`### ${section}\n`)).map((f) => f.text.split('\n\n')[1]);
    if (!bullets.length) continue;
    const heading = `### ${section}`;
    const at = out.split('\n').findIndex((line) => line === heading);
    if (at < 0) out = [out, `${heading}\n\n${bullets.join('\n')}`].filter(Boolean).join('\n\n');
    else {
      const lines = out.split('\n');
      const next = lines.findIndex((line, i) => i > at && line.startsWith('### '));
      const end = next < 0 ? lines.length : next;
      let insert = end;
      while (insert > at + 1 && !lines[insert - 1].trim()) insert--;
      lines.splice(insert, 0, ...bullets);
      out = lines.join('\n').trim();
    }
  }
  return { lines: changelogLines, ...bounds, body: out };
}

export function pendingNotes(text: string, fragments: { text: string }[]): string {
  return collectPendingNotes(text, fragments).body;
}

export function withPendingNotes(text: string, fragments: { text: string }[]): string {
  const { lines, start, end, body } = collectPendingNotes(text, fragments);
  if (fragments.length) lines.splice(start, end - start, '', body, '');
  return lines.join('\n');
}

/** Called only after the changelog and manifest have been written successfully. */
export function consumeFragments(fragments: { path: string }[]): void {
  for (const f of fragments) unlinkSync(f.path);
}
