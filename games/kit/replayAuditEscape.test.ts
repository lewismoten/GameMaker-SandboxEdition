// Built REC endings must be checked with their Escape intact, unlike demoCheck's extended runs.
import { describe, expect, it, vi } from 'vitest';
import { recordedDemo } from '@lewismoten/gamemaker-sandbox-tools/kit/recordedDemo';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { parseGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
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

describe.each([
  { id: 'flicker', gam: 'flk.gam', target: 61 },
  { id: 'twinkle', gam: 'twin.gam', target: 48 },
])('$id landmark at world column $target', ({ id, gam, target }) => {
  const escape = 60;
  // Keep the stock map and hero. Only the entrance and recorded input change.
  function replayFrom(column: number, rightTicks: number) {
    return audit([id], (files) => {
      const game = parseGame(files.get(gam)!);
      game.scenes[0].links[0].to.x = column;
      files.set(gam, serializeGame(game));
      // The entrance is raised. Let the hero land before pressing Right.
      const rec = rightTicks ? recordedDemo([40, 77, rightTicks, 205], escape - 40 - rightTicks, 2) : recordedDemo([], escape, 2);
      files.set('demo.rec', rec);
    });
  }

  it('rejects a fall at the landmark with no control held', async () => {
    const result = await replayFrom(target, 0);
    expect(result.rows).toEqual([[id, 'demo', 'FAIL', 'ESC', '2', escape, escape, escape + 2, expect.stringContaining('no movement')]]);
    expect(result.code).toBe(1);
  });

  // Right moves four pixels per tick. From one column back, the fifth tick crosses the 20-pixel tile boundary.
  it('reports the observed and required columns for a walk ending one tick short', async () => {
    const result = await replayFrom(target - 1, 4);
    expect(result.rows).toEqual([[id, 'demo', 'FAIL', 'ESC', '2', escape, escape, escape + 2, expect.stringContaining(`column ${target - 1}/${target}`)]]);
    expect(result.code).toBe(1);
  });

  it('accepts a walk ending exactly at the landmark', async () => {
    const result = await replayFrom(target - 1, 5);
    expect(result.rows).toEqual([[id, 'demo', 'PASS', 'ESC', '2', escape, escape, escape + 2, '']]);
    expect(result.code).toBe(0);
  });
});
