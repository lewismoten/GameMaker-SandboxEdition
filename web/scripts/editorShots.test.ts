// Check that editor screenshot runs preserve baselines and only write ready routes.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Browser } from 'playwright-core';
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

it('aborts before writing a screenshot when the map surface never appears', async () => {
  process.argv = ['node', 'editorShots', '--out', scratch, '--only', 'map'];
  const waitForSelector = vi.fn(async (selector: string) => {
    if (selector !== 'canvas') throw new Error('Map surface timed out');
  });
  const screenshot = vi.fn(async () => Buffer.from('themed loading shell'));
  const page = {
    goto: vi.fn(),
    emulateMedia: vi.fn(),
    waitForSelector,
    waitForTimeout: vi.fn(),
    addStyleTag: vi.fn(),
    evaluate: vi.fn(),
    mouse: { move: vi.fn() },
    screenshot,
    close: vi.fn(),
  };
  const ctx = { addInitScript: vi.fn(), newPage: () => page, close: vi.fn() };
  const perf = await import('./perfLib');
  vi.spyOn(perf, 'target').mockResolvedValue({ base: 'http://localhost', stop: vi.fn() });
  vi.spyOn(perf, 'launch').mockResolvedValue({ newContext: () => ctx, close: vi.fn() } as unknown as Browser);
  vi.spyOn(await import('./forceTheme'), 'assertTheme').mockResolvedValue();

  await expect(import('./editorShots')).rejects.toThrow('/#/p/look:blaster/bus3.map (light)');
  expect(waitForSelector.mock.calls[0][0]).toBe('main.editor [aria-label="The map (scroll with the arrow keys)"] .mt-stack canvas:not([aria-hidden])');
  expect(screenshot).not.toHaveBeenCalled();
  expect(readdirSync(scratch)).toEqual([]);
});
