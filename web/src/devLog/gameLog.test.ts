// Closing a player releases its flush callback, including when logging was never enabled.
import { afterEach, expect, it, vi } from 'vitest';
import type { Machine } from '@lewismoten/gamemaker-sandbox-engine/engine/machine';
import { Recorder } from '@lewismoten/gamemaker-sandbox-engine/engine/recorder';
import type { Session } from '@lewismoten/gamemaker-sandbox-engine/engine/scene';
import { newGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { attachGameLog } from './gameLog';
import { devLogEvent, devLogOn, onDevLogFlush } from './interactionLog';

vi.mock('./interactionLog', () => ({ devLogEvent: vi.fn(), devLogOn: vi.fn(), onDevLogFlush: vi.fn() }));
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each([false, true])('unsubscribes on disposal with logging enabled = %s, handing over remaining input once', (enabled) => {
  vi.stubGlobal('location', { pathname: '/', search: '', hash: '' });
  vi.mocked(devLogOn).mockReturnValue(enabled);
  const off = vi.fn();
  vi.mocked(onDevLogFlush).mockReturnValue(off);
  const s = { rec: new Recorder(), game: newGame('Test'), speed: {}, timerCounter: 1 } as Session;
  const dispose = attachGameLog(s, {} as Machine, { gam: 'test.gam' });
  expect(onDevLogFlush).toHaveBeenCalledOnce();
  s.rec.initRecord();
  s.rec.doRecord(77);
  expect(off).not.toHaveBeenCalled();
  dispose();
  expect(off).toHaveBeenCalledOnce();
  const inputs = () => vi.mocked(devLogEvent).mock.calls.filter(([kind]) => kind === 'game-input');
  expect(inputs()).toHaveLength(enabled ? 1 : 0);
  if (enabled) expect(inputs()[0][1]).toMatchObject({ ev: [1, 77] });
  dispose();
  expect(inputs()).toHaveLength(enabled ? 1 : 0);
});
