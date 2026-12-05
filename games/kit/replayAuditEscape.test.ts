// Built REC endings must be checked with their Escape intact, unlike demoCheck's extended runs.
import { expect, it, vi } from 'vitest';
import { CHARBL, MONBL } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { recordedDemo } from '@lewismoten/gamemaker-sandbox-tools/kit/recordedDemo';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import type { GameFiles } from '../../web/src/project/files';
import { KEY_ENTER } from '../fireworks/src/hero';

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

it.each([true, false])('checks a stationary Fireworks demo between both launchers (Enter pressed=%s)', async (pressEnter) => {
  const { parseGame, serializeGame } = await import('@lewismoten/gamemaker-sandbox-engine/formats/game');
  const result = await audit(['fireworks'], (files) => {
    const game = parseGame(files.get('fw.gam')!);
    game.scenes[0].links.find((link) => link.toScene === 2)!.to = { x: 29, y: 20 };
    files.set('fw.gam', serializeGame(game));
    files.set('demo.rec', pressEnter ? recordedDemo([60, 28, 3, 156], 722, 2) : recordedDemo([], 785, 2));
  });
  expect(result.rows).toEqual([
    ['fireworks', 'demo', pressEnter ? 'PASS' : 'FAIL', 'ESC', '2', 785, 785, 787, pressEnter ? '' : expect.stringContaining('Enter')],
  ]);
  expect(result.code).toBe(pressEnter ? 0 : 1);
});

it('rejects the original Fireworks recording when its Enter frame cannot launch a rocket', async () => {
  const result = await audit(['fireworks'], (files) => {
    const hero = parseCharacter(files.get('hero.chr')!);
    const launch = hero.sequences.find((seq) => seq.key === KEY_ENTER)!;
    launch.frames.find((frame) => frame.pic2 === MONBL)!.pic2 = CHARBL;
    files.set('hero.chr', serializeCharacter(hero));
  });
  expect(result.rows).toEqual([['fireworks', 'demo', 'FAIL', 'ESC', '2', 845, 845, 847, expect.stringContaining('no player rocket observed')]]);
  expect(result.code).toBe(1);
});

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
