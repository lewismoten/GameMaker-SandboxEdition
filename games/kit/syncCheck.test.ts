// Exercise the CLI's advice with a built game and an optional missing disk.
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { readMetadata } from '../../web/scripts/levelMetadataFiles';

vi.mock('node:fs', () => ({ readdirSync: () => ['built', 'missing'], existsSync: vi.fn(), readFileSync: vi.fn() }));
vi.mock('../../web/scripts/levelMetadataFiles', () => ({ readMetadata: vi.fn() }));
vi.mock('../../web/scripts/levelSecretsScan', () => ({ scanLevelSecrets: () => ({ built: {} }) }));
vi.mock('../../web/scripts/levelViewsScan', () => ({ levelViewsHash: () => 'current' }));

afterEach(() => vi.restoreAllMocks());

async function check(ids: string[], saved: Record<string, unknown>, missingDisk = true) {
  vi.resetModules();
  const files = new Set([join('built', 'disk'), join('built', 'about.json')]);
  if (missingDisk) files.add(join('missing', 'about.json'));
  vi.mocked(existsSync).mockImplementation((path) => files.has(join(basename(dirname(String(path))), basename(String(path)))));
  vi.mocked(readMetadata).mockImplementation((path) => (basename(path) === 'levelSecrets' ? saved : { built: { hash: 'current' } }));
  vi.spyOn(process, 'argv', 'get').mockReturnValue(['node', 'syncCheck.ts', ...ids]);
  const output = vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
  await expect(import('./syncCheck')).rejects.toThrow('exit 1');
  return output.mock.calls.flat().join('\n');
}

it.each([{ missing: {} }, {}])('requires a full build when another game was skipped (saved entries %j)', async (entries) => {
  const output = await check(['built'], { built: { old: [1] }, ...entries });
  expect(output).toContain('built: levelSecrets/<id>.json is out of date');
  expect(output).toContain('1 unbuilt game not compared');
  expect(output).toContain('build every game first (npm run build:games)');
  expect(output).not.toContain('scripts/levelSecrets.ts');
});

it.each([{ missing: {} }, {}])('gives a named unbuilt game its build command (saved entries %j)', async (entries) => {
  const output = await check(['missing'], { built: {}, ...entries });
  expect(output).toContain('missing: not built (npm run build:games -- --game missing)');
  expect(output).not.toContain('out of date');
  expect(output).not.toContain('Rerun:');
});

it('withholds regeneration when the only missing disk was named alongside a stale game', async () => {
  const output = await check(['built', 'missing'], { built: { old: [1] }, missing: {} });
  expect(output).toContain('build every game first (npm run build:games)');
  expect(output).not.toContain('scripts/levelSecrets.ts');
});

it('recommends regeneration for stale metadata on a full build', async () => {
  const output = await check(['built'], { built: { old: [1] } }, false);
  expect(output).toContain('Rerun: npx vite-node scripts/levelSecrets.ts');
});
