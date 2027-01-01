// The level check's file checks and its whole report, on the tiny game in testGame.ts.
import { describe, expect, it, vi } from 'vitest';
import { GameFiles } from '../../project/files';
import { parseBlocks, serializeBlocks, BACKBL } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { emptyScene, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { hazardArt, opposites, everyTickBlocks, waits, TICK_S } from './checks/blockChecks';
import { mentions } from './checks/gameChecks';
import { sealed } from './checks/sealed';
import { isHard, kindOf } from './findings';
import { runChecks } from './report';
import * as playtest from './playtest';
import { scenesOf } from './sceneData';
import { SceneSim } from './sim';
import { COIN, SPIKES, testGame } from './testGame';

// prettier-ignore
const ROWS = [
  '##########',
  '#........#',
  '#........#',
  '#E.S..^..#',
  '##########',
];

const sceneOf = (t: ReturnType<typeof testGame>) => scenesOf(t.game, t)[0];

describe('the level check’s file checks', () => {
  it('finds hazard art that fills a quarter of its cell', () => {
    const f = hazardArt(sceneOf(testGame(ROWS)));
    expect(f.map((x) => x.where.block?.n)).toEqual([SPIKES]);
    expect(f[0].title).toContain('25%');
  });

  it('finds a block that scores every tick, and opposite pulls side by side', () => {
    const t = testGame(['##########', '#..ab....#', '#..ab....#', '#E.S..c..#', '##########']);
    const bbl = parseBlocks(t.files.get('test.bbl')!, BACKBL);
    bbl[COIN].touchBl = COIN;
    bbl[10].grav = 2;
    bbl[11].grav = 8;
    t.files.set('test.bbl', serializeBlocks(bbl));
    const map = t.files.get('test.map')!;
    // 'a' and 'b' are painted as air by testGame: make them the two opposite blocks
    for (const y of [1, 2]) {
      map[(y * 100 + 3) * 2] = 10;
      map[(y * 100 + 4) * 2] = 11;
    }
    const d = sceneOf(t);
    expect(everyTickBlocks(d).map((x) => x.where.block?.n)).toEqual([COIN]);
    expect(opposites(d)).toHaveLength(1);
  });

  it('leaves out a block that scores every tick on a goal or sealed in', () => {
    // coins: one on the exit's cell (touching it ends the scene), one walled in, one in reach
    const t = testGame(['##########', '#........#', '#........#', '#E.S..c..#', '##########', '#####c####', '##########']);
    const bbl = parseBlocks(t.files.get('test.bbl')!, BACKBL);
    bbl[COIN].touchBl = COIN;
    t.files.set('test.bbl', serializeBlocks(bbl));
    const map = t.files.get('test.map')!;
    map[(3 * 100 + 1) * 2] = COIN;
    const f = everyTickBlocks(sceneOf(t));
    expect(f).toHaveLength(1);
    expect(f[0].where.cells).toEqual([306]);
  });

  it('times a block that stays shut too long, only where it stands in the way', () => {
    const shutFor = (rows: string[]) => {
      const t = testGame(rows);
      const bbl = parseBlocks(t.files.get('test.bbl')!, BACKBL);
      Object.assign(bbl[SPIKES], { nextBl: 20, ntime: 90, solid: 15 });
      Object.assign(bbl[20], { nextBl: SPIKES, ntime: 10 });
      t.files.set('test.bbl', serializeBlocks(bbl));
      return waits(sceneOf(t));
    };
    // the door between the start and the exit, in a low passage
    const f = shutFor(['##########', '##########', '#..#.....#', '#E.^.S...#', '##########']);
    expect(f).toHaveLength(1);
    expect(f[0].title).toContain('4.9 s');
    // off the way on (past the start, away from the exit): scenery
    expect(shutFor(ROWS)).toHaveLength(0);
  });

  it('finds a coin sealed in a wall without playing', () => {
    const t = testGame(['##########', '#........#', '#........#', '#E.S.....#', '##########', '#c########', '##########']);
    const f = sealed(sceneOf(t), t.game);
    expect(f.map((x) => x.where.cell)).toEqual([501]);
  });

  it('knows a key is named in the text', () => {
    expect(mentions('Press SPACE to jump', 57)).toBe(true);
    expect(mentions('F digs a hole', 33)).toBe(true);
    expect(mentions('Find the key', 33)).toBe(false);
  });

  it('reports a whole game, play included', async () => {
    const t = testGame(ROWS);
    const r = await runChecks(new GameFiles(t.files));
    expect(r.won).toBe(true);
    expect(r.runs).toHaveLength(1);
    expect(r.findings.some((f) => f.check === 'hazard-art')).toBe(true);
    expect(r.findings.some((f) => f.check === 'ending')).toBe(true);
  });

  it('applies the same place limit to the ordinary and steady searches', async () => {
    const files = new GameFiles(testGame(ROWS).files);
    const r = await runChecks(files, { scene: 2, steadyMs: 300, maxNodes: 1, budgetMs: Infinity });
    expect(r.runs[0]).toMatchObject({ places: 1, ticks: 0, complete: false, exits: [] });
    // With only the entry place, neither search can take a step toward the nearby exit.
    expect(r.findings.find((f) => f.check === 'steady')?.title).toContain('no route was found');
    expect(r.findings.find((f) => f.check === 'coverage')?.title).toBe('The bot stopped after 1 place (0 s)');
    expect(r.findings.find((f) => f.check === 'steady')?.detail).toContain('before the search stopped');
    expect(r.findings.map((f) => `${f.title} ${f.detail ?? ''}`).join(' ')).not.toMatch(/ran out of time|in the time it had/);
  });

  it.each([50, 55, 100, 275, 300, 550, 1000, 2000])('honors a %i ms minimum between steady key changes', async (steadyMs) => {
    const replay = vi.spyOn(playtest, 'replayScene');
    try {
      await runChecks(new GameFiles(testGame(ROWS).files), { scene: 2, steadyMs, maxNodes: 1, budgetMs: Infinity });
      expect(replay).toHaveBeenCalled();
      for (const [, , , options] of replay.mock.calls) {
        const ticks = options!.steadyTicks!;
        expect(ticks * TICK_S * 1000).toBeGreaterThanOrEqual(steadyMs);
        expect((ticks - 1) * TICK_S * 1000).toBeLessThan(steadyMs);
        if (steadyMs === 300) expect(ticks).toBe(6);
      }
    } finally {
      replay.mockRestore();
    }
  });

  it('caps an oversized steady duration and stops mid-move at the search deadline', async () => {
    const replay = vi.spyOn(playtest, 'replayScene');
    const tick = vi.spyOn(SceneSim.prototype, 'tick');
    // Charge ten milliseconds per real simulation tick, independent of host speed.
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => tick.mock.calls.length * 10);
    try {
      await runChecks(new GameFiles(testGame(ROWS).files), { scene: 2, steadyMs: 10_000, maxNodes: 2, budgetMs: 100 });
      expect(replay).toHaveBeenCalled();
      expect(replay.mock.calls[0][3]?.steadyTicks).toBe(37);
      const steady = await replay.mock.results[0].value;
      expect(steady?.ex).toMatchObject({ complete: false, ticks: 10, ms: 100 });
      expect(steady?.ex.places[0].done).toBe(false);
    } finally {
      clock.mockRestore();
      tick.mockRestore();
      replay.mockRestore();
    }
  });

  it.each([0, -1, NaN, Infinity])('skips the steady replay for a disabled or invalid duration (%s)', async (steadyMs) => {
    const replay = vi.spyOn(playtest, 'replayScene');
    try {
      await runChecks(new GameFiles(testGame(ROWS).files), { scene: 2, steadyMs, maxNodes: 1 });
      expect(replay).not.toHaveBeenCalled();
    } finally {
      replay.mockRestore();
    }
  });

  it.each([3, undefined])('names an unnamed scene only once after an unused slot (scene %s)', async (scene) => {
    const t = testGame(ROWS);
    t.game.scenes.splice(2, 0, emptyScene());
    t.game.scenes[3].desc = '';
    t.game.scenes[0].links[0].toScene = 3;
    t.files.set('test.gam', serializeGame(t.game));
    t.files.delete('test.cbl');
    const r = await runChecks(new GameFiles(t.files), { scene, steadyMs: 300 });
    expect(r.findings.filter(isHard)).toContainEqual(expect.objectContaining({ check: 'missing-file', where: { scene: 3, file: 'test.cbl' } }));
    expect(r.findings.find((f) => f.check === 'steady')).toMatchObject({
      title: 'Slower hands could not be checked in scene 3',
      where: { scene: 3 },
    });
  });

  it.each([
    [2, 300],
    [undefined, 300],
    [2, undefined],
    [undefined, undefined],
  ] as const)('gives a fallback for an empty playtest exception (scene %s, steady %s)', async (scene, steadyMs) => {
    const tick = vi.spyOn(SceneSim.prototype, 'tick').mockRejectedValue(new Error());
    try {
      const r = await runChecks(new GameFiles(testGame(ROWS).files), { scene, steadyMs });
      const failure = r.findings.find((f) => f.check === (steadyMs ? 'steady' : 'coverage'));
      expect(failure).toMatchObject({
        title: steadyMs ? 'Slower hands could not be checked in Level (scene 2)' : 'The bot couldn’t play Level',
        detail: steadyMs
          ? 'The ordinary playtest failed before the comparison could run. No error message was provided.'
          : 'No error message was provided. Nothing in it was played, so its play checks didn’t run.',
        where: { scene: 2 },
      });
      expect(kindOf(failure!)).toBe('warning');
      expect(tick).toHaveBeenCalled();
    } finally {
      tick.mockRestore();
    }
  });

  it.each([2, undefined])('shows the ordinary playtest failure in Warnings with slower hands enabled (scene %s)', async (scene) => {
    const t = testGame(ROWS);
    t.files.delete('test.cbl');
    const r = await runChecks(new GameFiles(t.files), { scene, steadyMs: 300 });
    const warnings = r.findings.filter((f) => kindOf(f) === 'warning');
    expect(warnings.find((f) => f.check === 'steady')).toMatchObject({
      severity: 'warning',
      where: { scene: 2 },
      detail: expect.stringContaining('test.cbl'),
    });
  });
});
