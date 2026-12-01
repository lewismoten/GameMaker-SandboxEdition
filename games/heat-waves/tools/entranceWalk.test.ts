// Change only the live map so the entrance walk exercises real gravity and collisions.
import { MLEN } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { expect, it } from 'vitest';
import { checkEntranceWalk } from '../../kit/starter/entranceWalk';
import { ORIGIN } from '../../kit/starter/map';
import { GROUND_ROW } from '../src/view';
import { play } from './play';

const road = (ORIGIN + GROUND_ROW) * MLEN + ORIGIN;
const expectedY = (GROUND_ROW - 1) * 20;

it('rejects a raised floor at the left turnaround', async () => {
  const { bot, sim } = await play(undefined, 0);
  sim.w.map.copyWithin(road - 2 * MLEN + 1, road + 1, road + 13);
  await expect(checkEntranceWalk(bot, 4, 10, expectedY)).rejects.toThrow(/left.*y=120/);
});

it('rejects a lower road at the right turnaround after a normal left landing', async () => {
  const { bot, sim } = await play(undefined, 0);
  sim.w.map.copyWithin(road + 9, road - MLEN + 9, road - MLEN + 13);
  await expect(checkEntranceWalk(bot, 4, 10, expectedY)).rejects.toThrow(/right.*y=180/);
});
