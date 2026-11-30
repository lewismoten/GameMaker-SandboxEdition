import { describe, expect, it } from 'vitest';
import { noteNewestMonster, takeNewestMonster } from './newestMonster';

describe('newest monster', () => {
  it('is handed over once, per project', () => {
    const a = {};
    const b = {};
    noteNewestMonster(a, 'A.MON', 38);
    expect(takeNewestMonster(b, 'A.MON')).toBeUndefined();
    expect(takeNewestMonster(a, 'A.MON')).toBe(38);
    expect(takeNewestMonster(a, 'A.MON')).toBeUndefined();
  });

  it('keeps the slot until a map opens with the matching monster file', () => {
    const project = {};
    noteNewestMonster(project, 'a.mon', 38);
    expect(takeNewestMonster(project, 'B.MON')).toBeUndefined();
    expect(takeNewestMonster(project, 'A.Mon')).toBe(38);
    expect(takeNewestMonster(project, 'a.mon')).toBeUndefined();
  });
});
