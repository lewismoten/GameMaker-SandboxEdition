// DAST may refresh its own reports. Other directories, including old unmarked renders, stay with their owner.
import { randomUUID } from 'node:crypto';
import {
  closeSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  rmdirSync,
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
  if (!lstatSync(out, { throwIfNoEntry: false })) return;
  for (const name of readdirSync(out)) {
    if (locked && (name === lock || checkPrivateClaim(out, name))) continue;
    if (!marked) throw new Error(`Refusing to claim a nonempty DAST output directory: ${out}`);
  }
}

export function prepareOutput(out: string, games: string): void {
  checkOutput(out, games, false);
  mkdirSync(out, { recursive: true });
}

export function assertGameId(id: string): void {
  if (!id || basename(id) !== id || id === '.' || id === '..') throw new Error(`Expected a game directory name: ${id}`);
}

const blankLockGraceMs = 10_000;
const liveLockWaitMs = 5 * 60_000;

function errno(e: unknown): string | undefined {
  return (e as NodeJS.ErrnoException).code;
}

function dead(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return false;
  } catch (e) {
    // EPERM also identifies a live process.
    return errno(e) === 'ESRCH';
  }
}

function unlinkIfPresent(path: string): boolean {
  try {
    unlinkSync(path);
    return true;
  } catch (e) {
    if (errno(e) === 'ENOENT') return false;
    throw e;
  }
}

// An empty directory can be retired even if another contender has already reused its name:
// rmdir cannot remove a directory containing that contender's stamp.
function removeEmpty(path: string): void {
  try {
    rmdirSync(path);
  } catch (e) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(errno(e) ?? '')) throw e;
  }
}

function recovered(path: string, pid?: number): void {
  console.log(`Recovered a stale DAST output lock from PID ${pid ?? '(unreadable)'}: ${path}`);
}

// Q723 used a regular file at this name. unlink can retire a legacy file but cannot
// remove the directory used by any successor, even if recovery pauses after reading.
function waitForLegacy(path: string, deadline: number): boolean {
  try {
    const fd = openSync(path, 'r');
    let pid: number | undefined;
    try {
      const stat = fstatSync(fd);
      if (stat.isDirectory()) return false;
      const match = /^([1-9]\d{0,9})\n$/.exec(readFileSync(fd, 'utf8'));
      if (match && Number(match[1]) <= 0x7fffffff) pid = Number(match[1]);
      if (pid === undefined ? Date.now() - stat.mtimeMs <= blankLockGraceMs : waitForPid(pid, path, deadline)) return true;
    } finally {
      closeSync(fd);
    }
    if (unlinkIfPresent(path)) recovered(path, pid);
  } catch (e) {
    if (errno(e) === 'ENOENT' || errno(e) === 'EISDIR') return false;
    // Windows reports EPERM when the legacy path has become a directory.
    const now = lstatSync(path, { throwIfNoEntry: false });
    if (errno(e) !== 'EPERM' || (now && !now.isDirectory())) throw e;
  }
  return false;
}

const prefix = '.dast-claim-';
const stampPattern = /^([1-9]\d{0,9})-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function waitForPid(pid: number, path: string, deadline: number): boolean {
  if (dead(pid)) return false;
  if (performance.now() >= deadline) throw new Error(`Timed out waiting for DAST output lock naming live PID ${pid}: ${path}`);
  return true;
}

// A nonempty directory cannot be replaced by rename. Only the writer that owns
// this exact stamp, or a contender that proves its PID is dead, can empty it.
function waitForOwner(path: string, deadline: number): boolean {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return false;
  if (stat.isFile()) return waitForLegacy(path, deadline);
  if (!stat.isDirectory()) throw new Error(`Unrecognized DAST output lock: ${path}`);
  let stamps: string[];
  try {
    stamps = readdirSync(path);
  } catch (e) {
    if (errno(e) === 'ENOENT') return false;
    throw e;
  }
  if (stamps.length) {
    const [stamp] = stamps;
    const match = stampPattern.exec(stamp);
    if (stamps.length !== 1 || !match) throw new Error(`Unrecognized DAST output lock: ${path}`);
    const pid = Number(match[1]);
    if (waitForPid(pid, path, deadline)) return true;
    if (unlinkIfPresent(join(path, stamp))) recovered(path, pid);
  }
  removeEmpty(path);
  return false;
}

// A process killed during acquisition may leave its private directory, empty or stamped.
// Only touch its unique stamp and an empty directory, never recursively delete a claim.
function checkPrivateClaim(out: string, name: string): boolean {
  if (!name.startsWith(prefix)) return false;
  const token = name.slice(prefix.length);
  const match = stampPattern.exec(token);
  if (!match) return false;
  const dir = join(out, name);
  try {
    if (!lstatSync(dir).isDirectory()) return false;
    const files = readdirSync(dir, { withFileTypes: true });
    if (files.some((entry) => entry.name !== token || !entry.isFile())) return false;
    if (dead(Number(match[1]))) {
      unlinkIfPresent(join(dir, token));
      removeEmpty(dir);
    }
    return true;
  } catch (e) {
    if (errno(e) === 'ENOENT') return true; // The contender withdrew its claim.
    throw e;
  }
}

/** Hold one root's writer lock from preparation through both indexes, including failed renders. */
export async function withOutputLock(out: string, games: string, publish: () => Promise<void>): Promise<void> {
  checkLocation(out, games);
  mkdirSync(out, { recursive: true });
  const path = join(out, lock);
  const token = `${process.pid}-${randomUUID()}`;
  const stage = join(out, prefix + token);
  mkdirSync(stage);
  let held = false;
  let waiting = false;
  const deadline = performance.now() + liveLockWaitMs;
  try {
    writeFileSync(join(stage, token), `${process.pid}\n`, { flag: 'wx' });
    for (;;) {
      try {
        renameSync(stage, path);
        held = true;
        break;
      } catch (e) {
        // A regular file is a legacy lock. A nonempty directory holds a current writer's stamp.
        const code = errno(e);
        if (code === 'EPERM' || code === 'EACCES') {
          if (!lstatSync(path, { throwIfNoEntry: false })) throw e;
        } else if (!['ENOTDIR', 'EISDIR', 'ENOTEMPTY', 'EEXIST'].includes(code ?? '')) throw e;
      }
      if (!waitForOwner(path, deadline)) continue;
      if (!waiting) console.log(`Waiting for DAST output lock: ${path}`);
      waiting = true;
      await setTimeout(100);
    }
    checkOutput(out, games, true);
    await publish();
  } finally {
    const dir = held ? path : stage;
    unlinkIfPresent(join(dir, token));
    removeEmpty(dir);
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
