// Exercise the verifier without launching a production build or touching the real baseline.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('playwright-core', () => ({ chromium: {} }));
vi.mock('node:child_process', async (original) => ({ ...(await original<typeof import('node:child_process')>()), spawnSync: vi.fn() }));
vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  mkdtempSync: () => 'scratch',
  readdirSync: () => ['trace-test.json', 'tasks-test.json'],
  readFileSync: (path: string) => files[Object.keys(files).find((name) => path.endsWith(name)) ?? ''] ?? '{"rows":[]}',
  rmSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

// file contents by name ending (budgets, trace report, tasks report); anything else reads as an empty trace
let files: Record<string, string> = {};

afterEach(() => {
  files = {};
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.resetModules();
});

it('leaves the baseline alone when budget task collection fails during an update', async () => {
  vi.stubGlobal('process', { ...process, argv: [...process.argv, '--port', '5190', '--dist', 'dist', '--update'] });
  vi.mocked(spawnSync).mockImplementation((_command, args) => ({
    status: args?.includes('scripts/perfTasks.ts') ? 1 : 0,
    pid: 1,
    signal: null,
    output: [],
    stdout: Buffer.alloc(0),
    stderr: Buffer.alloc(0),
  }));
  await expect(import('./verifyPerf')).rejects.toThrow('scripts/perfTasks.ts');
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('rejects --runs before measuring when checking existing budgets', async () => {
  vi.stubGlobal('process', { ...process, argv: [...process.argv, '--port', '5190', '--dist', 'dist', '--runs', '2'] });
  await expect(import('./verifyPerf')).rejects.toThrow('--runs requires --update');
  expect(spawnSync).not.toHaveBeenCalled();
});

// a budget whose page or click is no longer measured (renamed route, tab or box) must fail, not pass silently
it.each([
  ['every budgeted item is measured', true, 0],
  ['a budgeted page and click are missing', false, 1],
])('checks budgets: %s', async (_name, complete, exitCode) => {
  const proc = { ...process, argv: [...process.argv, '--port', '5190', '--dist', 'dist'], exitCode: undefined as number | undefined };
  vi.stubGlobal('process', proc);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.mocked(spawnSync).mockReturnValue({ status: 0, pid: 1, signal: null, output: [], stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) });
  files = {
    'perfBudgets.json': JSON.stringify({
      pages: { home: { kb: 100, requests: 10 }, desk: { kb: 100, requests: 10 } },
      clicks: { 'desk: open Virus Blaster box': { inpMs: 144 } },
    }),
    'trace-test.json': JSON.stringify({ rows: [{ page: 'home', kb: 50, requests: 5 }, ...(complete ? [{ page: 'desk', kb: 50, requests: 5 }] : [])] }),
    'tasks-test.json': JSON.stringify({ steps: complete ? [{ step: 'desk: open Virus Blaster box', inpMs: 40 }] : [] }),
  };
  await import('./verifyPerf');
  expect(proc.exitCode).toBe(exitCode);
});

const ok = { status: 0, pid: 1, signal: null, output: [], stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
const fastBudgets = { pages: { home: { kb: 100, requests: 10 } }, clicks: { 'desk: open Virus Blaster box': { inpMs: 144 } } };
const traceRow = (readyMs: number) => JSON.stringify({ rows: [{ page: 'home', kb: 50, requests: 5, lcpMs: 900, readyMs }] });
const tasks = JSON.stringify({ steps: [{ step: 'desk: open Virus Blaster box', inpMs: 40, readyMs: 200 }] });

// the 4G budgets measure the same pages and clicks with --network 4g passed to both child scripts
it.each([
  ['within', 2000, 0],
  ['over', 5000, 1],
])('checks 4G budgets: %s', async (_name, readyMs, exitCode) => {
  const proc = { ...process, argv: [...process.argv, '--port', '5190', '--dist', 'dist'], exitCode: undefined as number | undefined };
  vi.stubGlobal('process', proc);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.mocked(spawnSync).mockReturnValue(ok);
  files = {
    'perfBudgets.json': JSON.stringify({
      ...fastBudgets,
      '4g': { about: '', pages: { home: { lcpMs: 2000, readyMs: 3000 } }, clicks: { 'desk: open Virus Blaster box': { readyMs: 600 } } },
    }),
    'trace-test.json': traceRow(readyMs),
    'tasks-test.json': tasks,
  };
  await import('./verifyPerf');
  expect(proc.exitCode).toBe(exitCode);
  const calls = vi.mocked(spawnSync).mock.calls.map(([, args]) => (args ?? []).join(' '));
  expect(calls.filter((c) => c.includes('--network 4g')).length).toBeGreaterThanOrEqual(2);
  expect(calls.some((c) => c.includes('scripts/perfTasks.ts') && c.includes('--throttle 4 --network 4g'))).toBe(true);
});

it('rewrites only the 4G budgets with --update --only 4g', async () => {
  vi.stubGlobal('process', { ...process, argv: [...process.argv, '--port', '5190', '--dist', 'dist', '--update', '--runs', '1', '--only', '4g'] });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.mocked(spawnSync).mockReturnValue(ok);
  files = { 'perfBudgets.json': JSON.stringify({ about: 'fast about', ...fastBudgets }), 'trace-test.json': traceRow(2000), 'tasks-test.json': tasks };
  await import('./verifyPerf');
  const written = JSON.parse(vi.mocked(writeFileSync).mock.calls[0][1] as string) as Record<string, Record<string, unknown>>;
  expect(written).toMatchObject({ about: 'fast about', ...fastBudgets });
  // median plus 50% or a fixed floor (1000 ms for pages, 300 ms for clicks), whichever is more
  expect(written['4g'].pages).toEqual({ home: { lcpMs: 1900, readyMs: 3000 } });
  expect(written['4g'].clicks).toEqual({ 'desk: open Virus Blaster box': { readyMs: 500 } });
  expect(vi.mocked(spawnSync).mock.calls.every(([, args]) => args?.includes('scripts/perfTrace.ts') !== true || args.includes('--network'))).toBe(true);
});

it('rejects --network, which verify:perf sets itself', async () => {
  vi.stubGlobal('process', { ...process, argv: [...process.argv, '--port', '5190', '--network', 'slow-4g'] });
  await expect(import('./verifyPerf')).rejects.toThrow('use --only fast|4g');
  expect(spawnSync).not.toHaveBeenCalled();
});
