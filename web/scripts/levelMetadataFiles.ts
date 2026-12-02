// Node-side per-game JSON storage for the Level Maps scans. Writes only changed files.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function readMetadata<T>(dir: string): Record<string, T> {
  if (!existsSync(dir)) return {};
  return Object.fromEntries(
    readdirSync(dir)
      .filter((n) => n.endsWith('.json'))
      .sort()
      .map((n) => [n.slice(0, -5), JSON.parse(readFileSync(join(dir, n), 'utf8')) as T]),
  );
}

export function writeMetadata<T>(dir: string, data: Record<string, T>): void {
  const entries = new Map<string, string>();
  for (const id of Object.keys(data).sort()) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || Buffer.byteLength(`${id}.json`) > 255) throw new Error(`Invalid game id: ${id}`);
    const json = JSON.stringify(data[id]);
    if (json === undefined) throw new Error(`Invalid JSON metadata for ${id}`);
    entries.set(id, `${json}\n`);
  }
  mkdirSync(dir, { recursive: true });
  // Read every target first, then stage changed files under short temporary names (a 255-byte ID has no room for a suffix),
  // rename them into place, and unlink retired entries last, so a failed write leaves the old files as they were.
  const changed = [...entries].filter(([id, text]) => {
    const path = join(dir, `${id}.json`);
    return !existsSync(path) || readFileSync(path, 'utf8') !== text;
  });
  const retired = readdirSync(dir).filter((n) => n.endsWith('.json') && !entries.has(n.slice(0, -5)));
  const staged: [string, string][] = [];
  try {
    for (const [id, text] of changed) {
      const temp = join(dir, `.metadata-${process.pid}-${staged.length}.tmp`);
      staged.push([temp, join(dir, `${id}.json`)]);
      writeFileSync(temp, text);
    }
  } catch (error) {
    for (const [temp] of staged) rmSync(temp, { force: true });
    throw error;
  }
  for (const [temp, path] of staged) renameSync(temp, path);
  for (const name of retired) unlinkSync(join(dir, name));
}
