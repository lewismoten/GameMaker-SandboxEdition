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
