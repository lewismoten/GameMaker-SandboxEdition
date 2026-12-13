// Built REC endings must be checked with their Escape intact, unlike demoCheck's extended runs.
import { describe, expect, it, vi } from 'vitest';
import { CHARBL, MONBL } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { recordedDemo } from '@lewismoten/gamemaker-sandbox-tools/kit/recordedDemo';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { parseGame, serializeGame, type Game } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { parseRecording, serializeRecording } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import type { GameFiles } from '../../web/src/project/files';
import { KEY_ENTER } from '../fireworks/src/hero';

// Each case replays a whole recording on the real engine (up to 14 s on a busy machine). A case that
// times out keeps replaying with headless.ts's stand-in window installed, and the next case's fresh
// engine import then finds window without document, so a short limit fails the rest of the file too.
vi.setConfig({ testTimeout: 60_000 });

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

// Patch the built Integrator file in this replay's private disk.
function editLinks(files: GameFiles, edit: (game: Game) => void) {
  const name = [...files.names()].find((file) => file.endsWith('.gam'))!;
  const game = parseGame(files.get(name)!);
  edit(game);
  files.set(name, serializeGame(game));
}

it.each([
  { walks: false, destination: 13 },
  { walks: false, destination: 17 },
  { walks: true, destination: 13 },
])('checks Colors movement on the link tick (walks=$walks, destination=$destination)', async ({ walks, destination }) => {
  const result = await audit(['colors'], (files) => {
    if (!walks) {
      const hero = parseCharacter(files.get('hero.chr')!);
      const right = hero.sequences.find((seq) => seq.key >> 8 === 77)!;
      for (const frame of right.frames) frame.x = 0;
      files.set('hero.chr', serializeCharacter(hero));
    }
    editLinks(files, (game) => {
      const exit = game.scenes[2].links.find((link) => link.toScene === 3)!;
      exit.from = { x: 13, y: 19 };
      exit.to = { x: destination, y: 19 };
    });
    files.set('demo.rec', recordedDemo([1, 77, 1, 205], 479, 2));
  });
  expect(result.rows).toEqual([['colors', 'demo', walks ? 'PASS' : 'FAIL', 'ESC', '2,3', 481, 481, 483, walks ? '' : expect.stringMatching(/no movement/)]]);
  expect(result.code).toBe(walks ? 0 : 1);
});

it.each([
  { id: 'flicker', arrival: 889, column: 61 },
  { id: 'twinkle', arrival: 369, column: 48 },
])(
  'checks $id on the tick before arrival and on arrival',
  async ({ id, arrival, column }) => {
    for (const escape of [arrival - 1, arrival]) {
      const result = await audit([id], (files) => {
        const prefix = [];
        let tick = 0;
        for (const key of parseRecording(files.get('demo.rec')!)) {
          if (tick + key.delta >= escape) break;
          tick += key.delta;
          prefix.push(key);
        }
        files.set('demo.rec', serializeRecording([...prefix, { delta: escape - tick, key: 1 }, { delta: 2, key: 129 }]));
      });
      const reached = escape === arrival;
      expect(result.rows).toEqual([
        [
          id,
          'demo',
          reached ? 'PASS' : 'FAIL',
          'ESC',
          '2',
          escape,
          escape,
          escape + 2,
          reached ? '' : expect.stringContaining(`column ${column - 1}/${column}`),
        ],
      ]);
      expect(result.code).toBe(reached ? 0 : 1);
    }
  },
  120000,
);

it('accepts Flicker arriving at the last flag on its original Escape tick', async () => {
  const result = await audit(['flicker'], (files) => {
    const keys = parseRecording(files.get('demo.rec')!);
    keys.at(-3)!.delta += 3; // Delay the final Right press from a delta of 103 to 106.
    keys.at(-2)!.delta -= 3; // Keep Escape at 892.
    files.set('demo.rec', serializeRecording(keys));
  });
  expect(result.rows).toEqual([['flicker', 'demo', 'PASS', 'ESC', '2', 892, 892, 894, '']]);
  expect(result.code).toBe(0);
});

it.each([
  { id: 'flicker', start: 62, escape: 892 },
  { id: 'twinkle', start: 52, escape: 681 },
])('rejects a $id start beyond its landmark', async ({ id, start, escape }) => {
  const result = await audit([id], (files) => {
    editLinks(files, (game) => {
      game.scenes[0].links.find((link) => link.toScene === 2)!.to = { x: start, y: 20 };
    });
    files.set('demo.rec', recordedDemo([2, 77, 2, 205], escape - 4, 2));
  });
  expect(result.rows).toEqual([[id, 'demo', 'FAIL', 'ESC', '2', escape, escape, escape + 2, expect.stringMatching(/missed landmark/)]]);
  expect(result.code).toBe(1);
});
