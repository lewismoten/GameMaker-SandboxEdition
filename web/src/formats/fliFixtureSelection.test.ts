// Register the real DOS comparison suite against an in-memory partial disk set.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Script } from 'node:vm';
import { transpileModule, ScriptTarget } from 'typescript';
import { expect, it } from 'vitest';
import * as fli from '@lewismoten/gamemaker-sandbox-engine/formats/fli';
import * as frames from '@lewismoten/gamemaker-sandbox-engine/formats/fliFrames';
import { fliFaults } from '@lewismoten/gamemaker-sandbox-engine/formats/fliLimits';

const source = readFileSync(new URL('./fliPlaygame.test.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
const compiled = transpileModule(source, { compilerOptions: { target: ScriptTarget.ESNext } }).outputText;
const pixels = new Uint8Array(64000);
const fixture = fli.encodeFli([pixels], new Uint8Array(768));

function register(packageOnly: boolean, available = ['goat/card4.fli', 'blaster/intro.fli']) {
  const tests: { name: string; skipped: boolean; run: () => void }[] = [];
  const registerTest = (skipped: boolean) => {
    const test = (name: string, run: () => void) => tests.push({ name, skipped, run });
    test.each = (names: string[]) => (name: string, run: (name: string) => void) => {
      for (const value of names) test(name.replace('%s', value), () => run(value));
    };
    return test;
  };
  const test = Object.assign(registerTest(false), { skipIf: (skip: boolean) => registerTest(skip) });
  const games = '/fixtures/games';
  const files = new Map(available.map((name) => [join(games, name.replace('/', '/disk/')), fixture]));
  const gameNames = ['carl', 'goat', 'blaster'];
  new Script(compiled).runInNewContext({
    ...fli,
    ...frames,
    fliFaults,
    join,
    Buffer,
    Uint8Array,
    DataView,
    __dirname: resolve(games, '../web/src/formats'),
    process: { env: { GM_SKIP_GAME_BUILD: packageOnly ? '1' : undefined } },
    describe: (_name: string, run: () => void) => run(),
    it: test,
    expect,
    existsSync: (path: string) => files.has(path) || path.endsWith('/build.ts') || [...files.keys()].some((file) => file.startsWith(`${path}/`)),
    readdirSync: (path: string) =>
      path === games ? gameNames : [...files.keys()].filter((file) => file.startsWith(`${path}/`)).map((file) => file.slice(path.length + 1)),
    readFileSync: (path: string) => {
      const bytes = files.get(path);
      if (!bytes) throw new Error(`Missing fixture: ${path}`);
      return bytes;
    },
  });
  return tests;
}

it('runs the full comparison and reports missing game disks in a partial fixture set', () => {
  const test = register(false).find((test) => test.name.startsWith('plays every game .FLI'))!;
  expect(test.skipped).toBe(false);
  expect(test.run).toThrow(/Missing built game disks/);
});

it('checks available named DOS regressions even when Carl is missing', () => {
  const tests = register(false);
  for (const fixture of ['goat/card4.fli', 'blaster/intro.fli']) {
    const test = tests.find((test) => test.name.includes(fixture))!;
    expect(test, fixture).toBeDefined();
    expect(test.skipped).toBe(false);
    expect(test.run).not.toThrow();
  }
  const missing = tests.find((test) => test.name.includes('carl/cover.fli'))!;
  expect(missing.skipped).toBe(false);
  expect(missing.run).toThrow(/Missing fixture/);
});

it('skips disk comparisons only in explicit package-only mode, even with complete fixtures', () => {
  const tests = register(true, ['carl/cover.fli', 'goat/card4.fli', 'blaster/intro.fli']);
  expect(tests.find((test) => test.name.startsWith('plays every game .FLI'))!.skipped).toBe(true);
  expect(tests.find((test) => test.name.startsWith('breaks on a chunk'))!.skipped).toBe(false);
  expect(tests.find((test) => test.name.startsWith('splits big frames'))!.skipped).toBe(false);
});
