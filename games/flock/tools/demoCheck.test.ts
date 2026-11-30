// Replay the title demo with four birds removed after the starting sample.
import { LASTMON } from '@lewismoten/gamemaker-sandbox-engine/formats/monster';
import { expect, it, vi } from 'vitest';
import { BIRD } from '../src/monsters';
import { GameSim } from './sim';

it('rejects a demo where only the lead bird keeps flying', async () => {
  const tick = GameSim.prototype.tick;
  const replay = vi.spyOn(GameSim.prototype, 'tick').mockImplementation(async function (this: GameSim) {
    const result = await tick.call(this);
    if (this.ticks === 2) {
      for (const bird of this.w.mm.filter((m) => m.monnum === BIRD).slice(1)) bird.monnum = LASTMON;
    }
    return result;
  });
  try {
    await expect(import('./demoCheck')).rejects.toThrow('expected five birds, found 1');
  } finally {
    replay.mockRestore();
  }
});
