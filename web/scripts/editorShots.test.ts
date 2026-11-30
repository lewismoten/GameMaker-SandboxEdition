// Reject aliases of the baseline before starting a server or capturing any screenshots.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const originalArgv = process.argv;
const scratchRoot = resolve(import.meta.dirname, '../../.tmp');
let scratch: string;
beforeEach(() => {
  vi.resetModules();
  mkdirSync(scratchRoot, { recursive: true });
  scratch = mkdtempSync(resolve(scratchRoot, 'editor-shots-'));
});
afterEach(() => {
  process.argv = originalArgv;
  vi.restoreAllMocks();
  rmSync(scratch, { recursive: true, force: true });
});

it.each(['same path', 'dot alias', 'parent alias', 'symbolic link', 'symbolic parent'])('preserves the baseline for %s', async (alias) => {
  const baseline = resolve(scratch, 'shots');
  mkdirSync(baseline);
  const file = resolve(baseline, 'map-light.png');
  writeFileSync(file, 'original baseline');
  let out = baseline;
  if (alias === 'dot alias') out = `${scratch}/./shots`;
  if (alias === 'parent alias') out = `${scratch}/shots/../shots`;
  if (alias === 'symbolic link') {
    out = resolve(scratch, 'alias');
    symlinkSync(baseline, out, 'dir');
  }
  if (alias === 'symbolic parent') {
    const parent = resolve(scratch, 'parent');
    symlinkSync(scratch, parent, 'dir');
    out = resolve(parent, 'shots');
  }
  process.argv = ['node', 'editorShots', '--out', out, '--compare', baseline, '--only', 'map'];
  const perf = await import('./perfLib');
  const target = vi.spyOn(perf, 'target').mockRejectedValue(new Error('capture started'));
  const launch = vi.spyOn(perf, 'launch');

  await expect(import('./editorShots')).rejects.toThrow('must refer to different directories');
  expect(target).not.toHaveBeenCalled();
  expect(launch).not.toHaveBeenCalled();
  expect(readFileSync(file, 'utf8')).toBe('original baseline');
});
