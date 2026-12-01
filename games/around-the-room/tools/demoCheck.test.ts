// Exercise the title demo checker with replay outcomes independent of the recorded keys.
import { expect, it, vi } from 'vitest';

const replay = vi.hoisted(() => vi.fn());
const recording = vi.hoisted(() => ({ keys: [] as { delta: number; key: number }[] }));
vi.mock('../../kit/walkthrough', () => ({ replay }));
vi.mock('node:fs', () => ({ readFileSync: () => new Uint8Array() }));
vi.mock('@lewismoten/gamemaker-sandbox-engine/formats/recording', () => ({ parseRecording: () => recording.keys }));

const walk = [
  { delta: 25, key: 77 },
  { delta: 9, key: 205 },
];
const esc = [
  { delta: 25, key: 1 },
  { delta: 2, key: 129 },
];

async function runCheck() {
  vi.resetModules();
  const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exit 1');
  });
  try {
    await import('./demoCheck');
    return undefined;
  } catch (e) {
    return e;
  } finally {
    exit.mockRestore();
  }
}

it.each([
  { name: 'replay error', scenes: [2, 3, 4, 5], error: new Error('timeout') },
  { name: 'repeated final lesson', scenes: [2, 3, 4, 5, 5], error: undefined },
])('rejects a $name with every key played', async ({ scenes, error }) => {
  recording.keys = [...walk, ...esc];
  replay.mockResolvedValue({ scenes, keysLeft: 0, error });
  expect(await runCheck()).toEqual(new Error('exit 1'));
});

it.each([
  { name: 'left press and release', ending: [75, 203] },
  { name: 'Esc release before press', ending: [129, 1] },
  { name: 'missing ending', ending: [] },
])('rejects a recording ending in $name instead of the Esc pair', async ({ ending }) => {
  recording.keys = [...walk, ...ending.map((key, i) => ({ delta: esc[i].delta, key }))];
  replay.mockReset();
  replay.mockResolvedValue({ scenes: [2, 3, 4, 5], keysLeft: 0, error: undefined });
  expect(await runCheck()).toEqual(new Error('exit 1'));
  expect(replay).not.toHaveBeenCalled();
});

it('replays every key but the Esc pair when the recording ends with it', async () => {
  recording.keys = [...walk, ...esc];
  replay.mockReset();
  replay.mockResolvedValue({ scenes: [2, 3, 4, 5], keysLeft: 0, error: undefined });
  expect(await runCheck()).toBeUndefined();
  expect(replay).toHaveBeenCalledTimes(1);
});
