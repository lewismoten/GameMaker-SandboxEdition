// DAST may refresh its own reports. Other directories, including old unmarked renders, stay with their owner.
import {
  closeSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const marker = '.dast-output';
const lock = '.dast-lock';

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

function checkLocation(out: string, games: string): void {
  const dest = canonical(out);
  const source = realpathSync(games);
  if (contains(source, dest) || contains(dest, source)) throw new Error(`DAST output overlaps the games directory: ${out}`);
}

function checkOutput(out: string, games: string, locked: boolean): void {
  checkLocation(out, games);
  const marked = owns(out, 'DAST reports\n');
  for (const name of ['index.html', 'candidates.json']) {
    const stat = lstatSync(join(out, name), { throwIfNoEntry: false });
    if (stat && (!marked || !stat.isFile() || stat.nlink !== 1)) throw new Error(`Refusing to replace unverified DAST output: ${join(out, name)}`);
  }
  if (!marked && lstatSync(out, { throwIfNoEntry: false }) && readdirSync(out).some((name) => !locked || name !== lock))
    throw new Error(`Refusing to claim a nonempty DAST output directory: ${out}`);
}

export function prepareOutput(out: string, games: string): void {
  checkOutput(out, games, false);
  mkdirSync(out, { recursive: true });
}

export function assertGameId(id: string): void {
  if (!id || basename(id) !== id || id === '.' || id === '..') throw new Error(`Expected a game directory name: ${id}`);
}

/** Hold one root's writer lock from preparation through both indexes, including failed renders. */
export async function withOutputLock(out: string, games: string, publish: () => Promise<void>): Promise<void> {
  // Reject source overlap before creating anything. Ownership checks must wait for the writer.
  checkLocation(out, games);
  mkdirSync(out, { recursive: true });
  const path = join(out, lock);
  let fd: number;
  let waiting = false;
  for (;;) {
    try {
      fd = openSync(path, 'wx');
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      if (!waiting) console.log(`Waiting for DAST output lock: ${path}`);
      waiting = true;
      await setTimeout(100);
    }
  }
  try {
    // The previous writer may have been writing the ownership marker while we waited.
    checkOutput(out, games, true);
    writeFileSync(fd, `${process.pid}\n`);
    await publish();
  } finally {
    closeSync(fd);
    unlinkSync(path);
  }
}

/** Stage a report beside its destination; retain the published report until rendering succeeds. */
export function prepareGameOutput(out: string, id: string): { dir: string; publish: () => void; discard: () => void } {
  assertGameId(id);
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
