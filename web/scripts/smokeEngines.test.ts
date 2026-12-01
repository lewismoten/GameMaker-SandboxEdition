// Exercise the real smoke runner and summary without installed browsers or real timeout waits.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { webkit, type Browser } from 'playwright-core';
import { afterEach, expect, it, vi } from 'vitest';
import * as perf from './perfLib';

const originalArgv = process.argv;
const originalExitCode = process.exitCode;
const scratchRoot = resolve(import.meta.dirname, '../../.tmp');
mkdirSync(scratchRoot, { recursive: true });
const scratch = mkdtempSync(resolve(scratchRoot, 'smoke-engines-'));
afterEach(() => {
  process.argv = originalArgv;
  process.exitCode = originalExitCode;
  vi.useRealTimers();
  vi.restoreAllMocks();
  rmSync(scratch, { recursive: true, force: true });
});

it('exits 1 for a WebKit flow timeout when the Chromium flow completes', async () => {
  vi.useFakeTimers();
  process.argv = ['node', 'smokeEngines', '--engines', 'webkit,chromium', '--profiles', 'desktop', '--flows', 'home', '--out', scratch];
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const stalledGoto = vi.fn(() => new Promise<void>(() => undefined));
  const browser = (goto: () => Promise<void>) =>
    ({
      newContext: async () => ({
        on: vi.fn(),
        newPage: async () => ({
          goto,
          waitForTimeout: async () => undefined,
          screenshot: async () => undefined,
          evaluate: async () => 0,
          close: async () => undefined,
        }),
        close: async () => undefined,
      }),
      close: async () => undefined,
    }) as unknown as Browser;
  vi.spyOn(webkit, 'executablePath').mockReturnValue(process.execPath);
  vi.spyOn(webkit, 'launch').mockResolvedValue(browser(stalledGoto));
  vi.spyOn(perf, 'launch').mockResolvedValue(browser(async () => undefined));
  const stop = vi.fn();
  vi.spyOn(perf, 'target').mockResolvedValue({ base: 'http://smoke.test', stop });

  const run = import('./smokeEngines');
  await vi.waitFor(() => expect(stalledGoto).toHaveBeenCalled(), { interval: 1 });
  await vi.advanceTimersByTimeAsync(75000);
  await run;

  expect(stop).toHaveBeenCalledOnce();
  expect(log).toHaveBeenCalledWith(expect.stringContaining('flow timeout 75 s'));
  expect(process.exitCode).toBe(1);
  expect(log).toHaveBeenCalledWith('\nFAIL: 1 engine-only failure(s).');
});
