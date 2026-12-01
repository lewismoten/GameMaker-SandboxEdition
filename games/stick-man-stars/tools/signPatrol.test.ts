// A sign's posts must never stand in a moving house's patrol (the shy tower walks 5 blocks from where it starts).
import { describe, expect, it } from 'vitest';
import { ORIGIN } from '../../kit/starter/map';
import { PLACED, buildLevels } from '../src/levels';
import { TOWER } from '../src/monsters';

describe('signs and patrols', () => {
  it('keeps every sign out of the shy tower patrol', () => {
    const { levels } = buildLevels();
    const hits: string[] = [];
    for (const l of levels) {
      const signs = PLACED.get(l.map) ?? [];
      for (const m of l.map.map.monsters.slice(0, 200)) {
        if (!m || m.monnum !== TOWER) continue;
        const x = m.curx - ORIGIN;
        const y = m.cury - ORIGIN;
        for (const s of signs) {
          const overlapsRow = s.y <= y && y < s.y + s.h;
          if (overlapsRow && s.x <= x + 5 && x <= s.x + s.w - 1) hits.push(`${l.title}: ${s.what} at ${s.x} vs tower ${x}..${x + 5}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
