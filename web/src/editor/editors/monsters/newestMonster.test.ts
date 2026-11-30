import { describe, expect, it } from 'vitest';
import { forgetUnusedNewestMonster, noteNewestMonster, takeNewestMonster } from './newestMonster';

/** Monster slots with the given ones in use. */
const slots = (...used: number[]) => Array.from({ length: 40 }, (_, i) => ({ used: used.includes(i) ? 1 : 0 }));

describe('newest monster', () => {
  it('is handed over once, per project', () => {
    const a = {};
    const b = {};
    noteNewestMonster(a, 'A.MON', 38);
    expect(takeNewestMonster(b, 'A.MON', slots(38))).toBeUndefined();
    expect(takeNewestMonster(a, 'A.MON', slots(38))).toBe(38);
    expect(takeNewestMonster(a, 'A.MON', slots(38))).toBeUndefined();
  });

  it('keeps the slot until a map opens with the matching monster file', () => {
    const project = {};
    noteNewestMonster(project, 'a.mon', 38);
    expect(takeNewestMonster(project, 'B.MON', slots(38))).toBeUndefined();
    expect(takeNewestMonster(project, 'A.Mon', slots(38))).toBe(38);
    expect(takeNewestMonster(project, 'a.mon', slots(38))).toBeUndefined();
  });

  it('is dropped when Undo empties the slot right away', () => {
    const project = {};
    noteNewestMonster(project, 'A.MON', 38);
    forgetUnusedNewestMonster(project, 'A.MON', slots());
    expect(takeNewestMonster(project, 'A.MON', slots(38))).toBeUndefined();
  });

  it('is dropped by Undo even after other maps opened in between', () => {
    const project = {};
    noteNewestMonster(project, 'A.MON', 38);
    for (let i = 0; i < 5; i++) expect(takeNewestMonster(project, 'B.MON', slots(38))).toBeUndefined();
    forgetUnusedNewestMonster(project, 'a.mon', slots());
    expect(takeNewestMonster(project, 'A.MON', slots(38))).toBeUndefined();
  });

  it('survives an Undo of something else that leaves the slot in use', () => {
    const project = {};
    noteNewestMonster(project, 'A.MON', 38);
    forgetUnusedNewestMonster(project, 'A.MON', slots(38));
    forgetUnusedNewestMonster(project, 'B.MON', slots());
    expect(takeNewestMonster(project, 'A.MON', slots(38))).toBe(38);
  });

  it('never offers a slot that is unused when the map takes it', () => {
    const project = {};
    noteNewestMonster(project, 'A.MON', 38);
    expect(takeNewestMonster(project, 'B.MON', slots())).toBeUndefined();
    expect(takeNewestMonster(project, 'A.MON', slots())).toBeUndefined();
    // the stale note is gone, so a later map doesn't pick it up either
    expect(takeNewestMonster(project, 'A.MON', slots(38))).toBeUndefined();
  });

  it('offers nothing when the monster file is gone', () => {
    const project = {};
    noteNewestMonster(project, 'A.MON', 38);
    expect(takeNewestMonster(project, 'A.MON', [])).toBeUndefined();
  });
});
