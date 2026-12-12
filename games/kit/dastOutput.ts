// DAST may refresh its own reports. Other directories, including old unmarked renders, stay with their owner.
import {
  closeSync,
  fstatSync,
  linkSync,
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

interface LockStamp {
  dev: number;
  ino: number;
  pid: number | undefined;
  mtimeMs: number;
}

// A live writer stamps its PID right after creating the lock, so an unreadable lock is only stale once it is this old.
const blankLockGraceMs = 10_000;

function errno(e: unknown): string | undefined {
  return (e as NodeJS.ErrnoException).code;
}

/** Read one lock file instance through its own descriptor, so the PID and inode describe the same file. */
function readLock(path: string): LockStamp | undefined {
  let fd: number;
  try {
    fd = openSync(path, 'r');
  } catch (e) {
    if (errno(e) === 'ENOENT') return undefined;
    throw e;
  }
  try {
    const match = /^([1-9]\d{0,9})\n$/.exec(readFileSync(fd, 'utf8'));
    const pid = match ? Number(match[1]) : undefined;
    const stat = fstatSync(fd);
    return { dev: stat.dev, ino: stat.ino, pid: pid !== undefined && pid <= 0x7fffffff ? pid : undefined, mtimeMs: stat.mtimeMs };
  } finally {
    closeSync(fd);
  }
}

function isStale(stamp: LockStamp): boolean {
  // Corrupt or empty content means a writer died mid-write, unless the writer may still be about to stamp it.
  if (stamp.pid === undefined) return Date.now() - stamp.mtimeMs > blankLockGraceMs;
  try {
    process.kill(stamp.pid, 0);
    return false;
  } catch (e) {
    // EPERM means the PID is alive under another user; only ESRCH proves the holder is gone.
    return errno(e) === 'ESRCH';
  }
}

/**
 * Claim a stale lock by parking it under a unique name, then verify the parked file is the one inspected.
 * Inode numbers are reused after unlink, so the parked file must also still carry the dead PID and still look stale.
 * A mismatch is restored with link(), which never replaces a newer lock.
 */
function claimStale(path: string, seen: LockStamp): 'recovered' | 'restored' | 'gone' {
  const parked = `${path}.stale-${process.pid}-${Date.now()}`;
  try {
    renameSync(path, parked);
  } catch (e) {
    if (errno(e) === 'ENOENT') return 'gone';
    throw e;
  }
  const now = readLock(parked);
  if (!now) return 'gone';
  if (now.dev === seen.dev && now.ino === seen.ino && now.pid === seen.pid && isStale(now)) {
    unlinkSync(parked);
    return 'recovered';
  }
  try {
    linkSync(parked, path);
    unlinkSync(parked);
  } catch (e) {
    if (errno(e) !== 'EEXIST') throw e;
    console.warn(`Could not restore a DAST output lock another writer may hold; it stays at ${parked}`);
  }
  return 'restored';
}

/** Release only the lock file this writer created; a recovered or replaced lock belongs to someone else. */
function releaseLock(path: string, fd: number): void {
  try {
    const mine = fstatSync(fd);
    const current = lstatSync(path, { throwIfNoEntry: false });
    if (current && current.dev === mine.dev && current.ino === mine.ino) unlinkSync(path);
  } finally {
    closeSync(fd);
  }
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
      if (errno(e) !== 'EEXIST') throw e;
    }
    // Stale-lock recovery is strong but not perfect: true atomicity would need a kernel lock (fcntl/flock), left out
    // on purpose (Q723). DAST runs on one machine with few writers, and the residual race costs a duplicate render pass,
    // not lost reports.
    const seen = readLock(path);
    if (!seen) continue;
    if (isStale(seen)) {
      const claimed = claimStale(path, seen);
      if (claimed === 'recovered') console.log(`Recovered a stale DAST output lock from PID ${seen.pid ?? '(unreadable)'}: ${path}`);
      if (claimed === 'restored') console.log(`Restored a DAST output lock that changed while it was being recovered: ${path}`);
      if (claimed !== 'restored') continue;
    }
    if (!waiting) console.log(`Waiting for DAST output lock: ${path}`);
    waiting = true;
    await setTimeout(100);
  }
  try {
    // Stamp the PID first so a waiter can tell this live lock from a stale one.
    writeFileSync(fd, `${process.pid}\n`);
    // The previous writer may have been writing the ownership marker while we waited.
    checkOutput(out, games, true);
    await publish();
  } finally {
    releaseLock(path, fd);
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
