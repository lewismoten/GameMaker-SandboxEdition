// DAST may refresh its own reports. Other directories, including old unmarked renders, stay with their owner.
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

const marker = '.dast-output';

function canonical(path: string): string {
  if (lstatSync(path, { throwIfNoEntry: false })) return realpathSync(path);
  return join(canonical(dirname(path)), basename(path));
}

function contains(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path);
}

function owns(dir: string, label: string): boolean {
  const path = join(dir, marker);
  return !!lstatSync(path, { throwIfNoEntry: false })?.isFile() && readFileSync(path, 'utf8') === label;
}

export function prepareOutput(out: string, games: string): void {
  const dest = canonical(out);
  const source = realpathSync(games);
  if (contains(source, dest) || contains(dest, source)) throw new Error(`DAST output overlaps the games directory: ${out}`);

  const marked = owns(out, 'DAST reports\n');
  for (const name of ['index.html', 'candidates.json']) {
    const stat = lstatSync(join(out, name), { throwIfNoEntry: false });
    if (stat && (!marked || !stat.isFile() || stat.nlink !== 1)) throw new Error(`Refusing to replace unverified DAST output: ${join(out, name)}`);
  }
  if (!marked && lstatSync(out, { throwIfNoEntry: false }) && readdirSync(out).length)
    throw new Error(`Refusing to claim a nonempty DAST output directory: ${out}`);
  mkdirSync(out, { recursive: true });
}

/** Stage a report beside its destination; retain the published report until rendering succeeds. */
export function prepareGameOutput(out: string, id: string): { dir: string; publish: () => void; discard: () => void } {
  if (!id || basename(id) !== id || id === '.' || id === '..') throw new Error(`Expected a game directory name: ${id}`);
  const dir = join(out, id);
  const label = `DAST game: ${id}\n`;
  const stat = lstatSync(dir, { throwIfNoEntry: false });
  if (stat) {
    if (!stat.isDirectory() || !owns(dir, label)) throw new Error(`Refusing to replace a directory without its DAST output marker: ${dir}`);
  }
  if (!owns(out, 'DAST reports\n')) writeFileSync(join(out, marker), 'DAST reports\n', { flag: 'wx' });
  const stage = mkdtempSync(join(out, `.${id}-stage-`));
  const report = join(stage, 'report');
  const previous = join(stage, 'previous');
  let published = false;
  const discard = () => {
    // If restoring the old directory also fails, keep its backup for recovery.
    if (!published && lstatSync(previous, { throwIfNoEntry: false })) return;
    rmSync(stage, { recursive: true, force: true });
  };
  try {
    mkdirSync(report);
    writeFileSync(join(report, marker), label, { flag: 'wx' });
  } catch (error) {
    discard();
    throw error;
  }
  return {
    dir: report,
    publish: () => {
      if (stat) renameSync(dir, previous);
      try {
        renameSync(report, dir);
        published = true;
      } catch (error) {
        if (stat) renameSync(previous, dir);
        throw error;
      }
    },
    discard,
  };
}
