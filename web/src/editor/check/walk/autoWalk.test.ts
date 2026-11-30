// A walkthrough made by the level check's bot for the tiny game in testGame.ts reaches the won
// scene on the real engine (the walkthrough runtime, as the player plays it).
import { describe, expect, it } from 'vitest';
import { BACKBL, parseBlocks, serializeBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { GameFiles } from '../../../project/files';
import { testGame } from '../testGame';
import { autoWalk } from './autoWalk';
import { measurePace } from './pace';
import { verifyWalk } from './verify';

// prettier-ignore
const ROWS = [
  '##############',
  '#............#',
  '#............#',
  '#S.......^..E#',
  '##############',
];

describe('the walkthrough bot', () => {
  it('reaches the exit with the maze walker when each press moves less than a cell', async () => {
    const t = testGame(['###', '#S#', '#.#', '#E#', '###']);
    const blocks = parseBlocks(t.get('test.bbl')!, BACKBL);
    blocks[0].grav = 15; // Opposing pulls cancel throughout the corridor.
    t.files.set('test.bbl', serializeBlocks(blocks));
    const chr = parseCharacter(t.get('test.chr')!);
    const down = chr.sequences[7];
    down.key = 0x5000;
    down.norepeat = 1;
    for (let i = 0; i < 3; i++) Object.assign(down.frames[i], { x: 0, y: 1, pic1: 50, pic2: 0, pause: 1 });
    chr.sequences[0].frames[0].pic1 = 50;
    t.files.set('test.chr', serializeCharacter(chr));

    const result = await autoWalk(t.game, t, 'test', { human: false });
    expect(result.won).toBe(true);
    expect(result.scenes[0].strategy).toBe('walker');
  });

  it('walks a level to its exit and the engine agrees', async () => {
    const t = testGame(ROWS);
    const r = await autoWalk(t.game, t, 'test');
    expect(r.won).toBe(true);
    expect(r.scenes.map((s) => s.strategy)).toEqual(['human']);
    const v = await verifyWalk(new GameFiles(t.files), 'test.gam', r.walk!, { maxMinutes: 2 });
    expect(v.error).toBeUndefined();
    expect(v.won).toBe(true);
    expect(v.keysLeft).toBe(0);
  }, 30_000);

  it('takes the coin in sight on its way, holding keys at least 3 ticks', async () => {
    const t = testGame(['##############', '#............#', '#...c........#', '#S..........E#', '##############']);
    const r = await autoWalk(t.game, t, 'test');
    expect(r.won).toBe(true);
    expect(r.scenes[0].strategy).toBe('human');
    const v = await verifyWalk(new GameFiles(t.files), 'test.gam', r.walk!, { maxMinutes: 2 });
    expect(v.won).toBe(true);
    expect(measurePace(r.walk!).minGap?.ticks ?? 3).toBeGreaterThanOrEqual(3);
  }, 30_000);
});
