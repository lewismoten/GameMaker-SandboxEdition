// Built REC endings must be checked with their Escape intact, unlike demoCheck's extended runs.
import { expect, it, vi } from 'vitest';
import { recordedDemo } from '@lewismoten/gamemaker-sandbox-tools/kit/recordedDemo';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import type { GameFiles } from '../../web/src/project/files';

async function audit(ids: string[], edit?: (files: GameFiles, id: string) => void) {
  vi.resetModules();
  const walkthrough = await import('./walkthrough');
  const readDisk = walkthrough.diskFiles;
  const disk = vi.spyOn(walkthrough, 'diskFiles').mockImplementation((id) => {
    const files = readDisk(id);
    edit?.(files, id);
    return files;
  });
  const argv = process.argv;
  const exitCode = process.exitCode;
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    process.argv = ['node', 'replayAudit.ts', 'demo', ...ids];
    await import('./replayAudit');
    return { rows: log.mock.calls.slice(), code: process.exitCode };
  } finally {
    process.argv = argv;
    process.exitCode = exitCode;
    log.mockRestore();
    disk.mockRestore();
  }
}

it('accepts the built Title Demo recording that reaches the third sign in the first hall', async () => {
  const result = await audit(['title-demo']);
  expect(result.rows).toEqual([['title-demo', 'demo', 'PASS', 'ESC', '2', 254, 254, 256, '']]);
  expect(result.code).toBe(0);
}, 120000);

it('rejects a Title Demo recording that taps Right three times and misses the third sign', async () => {
  const result = await audit(['title-demo'], (files) => {
    files.set('demo.rec', recordedDemo([21, 77, 1, 205, 50, 77, 1, 205, 50, 77, 1, 205], 130, 2));
  });
  expect(result.rows).toEqual([
    ['title-demo', 'demo', 'FAIL', 'ESC', '2', 254, 254, 256, expect.stringContaining('missed landmark "third sign" (column 13/33)')],
  ]);
  expect(result.code).toBe(1);
}, 120000);

it('accepts the exact recorded exits before the demoCheck-only trailing scene', async () => {
  const result = await audit(['colors', 'flicker', 'overhead', 'slippery-and-bouncy', 'twinkle']);
  expect(result.rows).toEqual([
    ['colors', 'demo', 'PASS', 'ESC', '2,3', 481, 481, 483, ''],
    ['flicker', 'demo', 'PASS', 'ESC', '2', 892, 892, 894, ''],
    ['overhead', 'demo', 'PASS', 'ESC', '2,3,4,3,6,5,7,5,7', 1176, 1176, 1178, ''],
    ['slippery-and-bouncy', 'demo', 'PASS', 'ESC', '2,3,4', 1193, 1193, 1195, ''],
    ['twinkle', 'demo', 'PASS', 'ESC', '2', 681, 681, 683, ''],
  ]);
  expect(result.code).toBe(0);
}, 120000);

it.each(['Escape only', 'Right walks in place', 'one short walk'])(
  'rejects %s at the original Escape ticks',
  async (variant) => {
    const result = await audit(['flicker', 'twinkle'], (files, id) => {
      if (variant === 'Right walks in place') {
        const hero = parseCharacter(files.get('hero.chr')!);
        const right = hero.sequences.find((seq) => seq.key >> 8 === 77)!;
        for (const frame of right.frames) frame.x = 0;
        files.set('hero.chr', serializeCharacter(hero));
      } else {
        const escape = id === 'flicker' ? 892 : 681;
        const keys = variant === 'one short walk' ? [21, 77, 20, 205] : [];
        files.set('demo.rec', recordedDemo(keys, escape - (keys.length ? 41 : 0), 2));
      }
    });
    const reason = variant === 'one short walk' ? /landmark/i : /no movement/i;
    expect(result.rows).toEqual([
      ['flicker', 'demo', 'FAIL', 'ESC', '2', 892, 892, 894, expect.stringMatching(reason)],
      ['twinkle', 'demo', 'FAIL', 'ESC', '2', 681, 681, 683, expect.stringMatching(reason)],
    ]);
    expect(result.code).toBe(1);
  },
  120000,
);
