// The level check's file checks and its whole report, on the tiny game in testGame.ts.
import { describe, expect, it } from 'vitest';
import { GameFiles } from '../../project/files';
import { parseBlocks, serializeBlocks, BACKBL } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { hazardArt, opposites, everyTickBlocks, waits } from './checks/blockChecks';
import { mentions } from './checks/gameChecks';
import { sealed } from './checks/sealed';
import { kindOf } from './findings';
import { runChecks } from './report';
import { scenesOf } from './sceneData';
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
