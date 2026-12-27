// FLAGS.EXE's command line, its counts of eggs and hearts (intermediate states, not just none and
// all), trophy tiers, the bill, the backup's text, and that its keys are the owners' and backed up.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flagLine, parseFlags, runFlags } from './flags';
import { BACKUP_KEYS, FlagError, HINT_CENTS_PER_MINUTE, ITEMS, overridesForCount, parseCount, parseTier } from './flagsItems';
import { makeBak, parseBak, restoreBak, writeBak } from './flagsBackup';
import { courseScope, parseGradeWord, withGrades } from './flagsDesk';
import { FLAGS_DIZ, FLAGS_NFO } from './flagsText';
import { FLAGS_HELP } from './flagsHelp';
import { sectionOfKey } from '../../backup/inventory';
import { statusOf as eggStatus } from '../../eggs/eggState';
import { huntComplete, statusOf as heartStatus } from '../../tinHearts/tinHearts';
import { TIER_NAMES, readTrophyOverrides, shownTier, tierOf } from '../../scoreTrophies/tiers';
import * as achievementStore from '../../achievements/store';
import * as goals from '../../achievements/goals';
import { ACHIEVEMENTS } from '../../achievements/catalog';
import * as files from '../../project/files';
import * as secretGames from '../../project/secretGames';
import { HintBill } from '../../desk/room/phone/hintBill';
import { deliver, loadCourier, saveCourier } from '../../courier/courierStore';

// Command tests use a writable disk; storage failures are covered in flagsBackup.test.ts.
vi.mock('./flagsBackupStore', async (original) => {
  let stored: string | undefined;
  return {
    ...(await original<typeof import('./flagsBackupStore')>()),
    backupStore: {
      load: async () => stored,
      save: async (text: string) => {
        stored = text;
      },
      keep: async (text: string, force: boolean) => {
        if (stored && !force) return { saved: false, text: stored };
        stored = text;
        return { saved: true, text };
      },
    },
  };
});
beforeEach(async () => {
  await writeBak(null);
  vi.spyOn(achievementStore, 'snapshotAchievements').mockImplementation(() => achievementStore.loadAchievements());
});

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const item = (id: string) => ITEMS.find((i) => i.id === id)!;

describe('FLAGS command line', () => {
  it('lists with no words, helps with /?, backs up and restores', () => {
    expect(parseFlags([])).toEqual({ kind: 'list' });
    expect(parseFlags(['/?'])).toEqual({ kind: 'help' });
    expect(parseFlags(['/backup'])).toEqual({ kind: 'backup', force: false });
    expect(parseFlags(['/RESTORE'])).toEqual({ kind: 'restore' });
  });
  it('allows /FORCE only with /BACKUP, including joined switches', () => {
    for (const args of [['/backup', '/force'], ['/force', '/backup'], ['/backup/force']]) expect(parseFlags(args)).toEqual({ kind: 'backup', force: true });
    for (const bad of [['/FORCE'], ['/RESTORE', '/FORCE'], ['/BACKUP', '/BACKUP'], ['/BACKUP', '/FORCE', 'SET']]) expect(parseFlags(bad).kind).toBe('error');
  });
  it('reads SET, CLEAR and RESET with their words', () => {
    expect(parseFlags(['set', 'hearts', '3'])).toEqual({ kind: 'do', verb: 'SET', what: 'hearts', words: ['3'] });
    expect(parseFlags(['RESET', 'ALL'])).toMatchObject({ kind: 'do', verb: 'RESET', what: 'ALL' });
  });
  it('says plainly what it will not do', () => {
    for (const bad of [['x'], ['SET'], ['SET', 'SAVEGAME'], ['CLEAR', 'ALL'], ['/X'], ['/BACKUP', 'SET']]) expect(parseFlags(bad).kind).toBe('error');
  });
});

describe('counts of eggs and hearts', () => {
  const states = Array.from({ length: 6 }, (_, i) => ({ id: `g${i}`, inSave: i === 1 || i === 4 }));
  const foundWith = (o: Record<string, 'added' | 'broken'>, f: typeof eggStatus) => states.filter((s) => f(s.inSave, o[s.id]).found).length;
  it('shows exactly n found for every n from none to all, eggs and hearts alike', () => {
    for (let n = 0; n <= states.length; n++) {
      const o = overridesForCount(states, n);
      expect(foundWith(o, eggStatus)).toBe(n);
      expect(foundWith(o, heartStatus)).toBe(n);
    }
  });
  it('needs no override where the saves already agree', () => {
    expect(overridesForCount(states, 6)).toEqual({ g0: 'added', g2: 'added', g3: 'added', g5: 'added' });
    expect(overridesForCount([{ id: 'a', inSave: true }], 1)).toEqual({});
  });
  it('3 of 5 hearts is not a finished hunt; all 5 is', () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ id: `h${i}`, inSave: false }));
    const found = (n: number) => five.map((s) => ({ id: s.id, found: heartStatus(s.inSave, overridesForCount(five, n)[s.id]).found }));
    expect(huntComplete(found(3))).toBe(false);
    expect(huntComplete(found(4))).toBe(false);
    expect(huntComplete(found(5))).toBe(true);
    expect(huntComplete(found(0))).toBe(false);
  });
  it('takes numbers, ALL and NONE, and refuses the rest', () => {
    expect(parseCount(['3'], 13, 'Eggs')).toBe(3);
    expect(parseCount(['all'], 13, 'Eggs')).toBe(13);
    expect(parseCount(['none'], 13, 'Eggs')).toBe(0);
    for (const bad of [[], ['14'], ['-1'], ['x']]) expect(() => parseCount(bad, 13, 'Eggs')).toThrow(FlagError);
  });
});

describe('FLAGS items', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memory());
    vi.stubGlobal('window', { dispatchEvent: () => true });
  });
  it('shows every trophy tier by name or number and goes back to the earned one', async () => {
    for (let t = 0; t <= 5; t++) {
      await item('TROPHY').set!(['best', String(t)]);
      expect(shownTier('best', 0)).toBe(t);
      expect(shownTier('total', 0)).toBe(tierOf('total', 0));
    }
    await item('TROPHY').set!(['total', 'Gaudy']);
    expect(readTrophyOverrides().total).toBe(5);
    await item('TROPHY').clear!(['total']);
    expect(readTrophyOverrides().total).toBeUndefined();
    await item('TROPHY').reset!();
    expect(readTrophyOverrides()).toEqual({});
    expect(parseTier('silver')).toBe(TIER_NAMES.indexOf('Silver'));
    expect(() => parseTier('9')).toThrow(FlagError);
  });
  it('counts one BBS call, file point and sign-up in the singular', async () => {
    const caller = { calls: 1, dlFiles: 0, dlBytes: 0, counted: 0, ulFiles: 0, ulBytes: 0, ulTries: 0 };
    localStorage.setItem('gm-bbs-sandbox-user', JSON.stringify(caller));
    localStorage.setItem('gm-bbs-signups', JSON.stringify(['x']));
    expect(await item('BBS').show()).toBe('1 call, 11 file points; 1 callback sign-up');
    localStorage.setItem('gm-bbs-sandbox-user', JSON.stringify({ ...caller, calls: 2, counted: 11 }));
    localStorage.setItem('gm-bbs-signups', JSON.stringify([]));
    expect(await item('BBS').show()).toBe('2 calls, 1 file point; 0 callback sign-ups');
    await item('BBS').reset!();
  });
  it('sets and clears the phone bill by minutes', async () => {
    vi.spyOn(achievementStore, 'loadAchievements').mockResolvedValue({ unlocked: {}, progress: {}, sets: {} });
    const lines: string[] = [];
    const host = { screen: { print: (line: string) => lines.push(line) } } as never;
    await runFlags(host, ['/?']);
    expect(lines.join('')).toContain('SET BILL 45');
    lines.length = 0;
    await runFlags(host, ['SET', 'BILL', '1']);
    expect(lines.join('')).toContain('The bill now counts 1 minute.');
    expect(await item('BILL').show()).toBe('$1.99 (1 minute listened)');
    expect(new HintBill(() => localStorage).cents).toBe(199);
    await item('BILL').set!(['30']);
    expect(await item('BILL').show()).toBe('$59.70 (30 minutes listened)');
    await item('BILL').clear!([]);
    expect(await item('BILL').show()).toContain('$0.00');
    await expect(item('BILL').set!(['x'])).rejects.toThrow(FlagError);
    vi.restoreAllMocks();
  });
  it('clears the registration mail and nothing else', async () => {
    localStorage.setItem('gm-reg-mail', '{}');
    localStorage.setItem('gm-reg-reply', '{}');
    localStorage.setItem('gm-mug', 'keep');
    await item('MAIL').clear!([]);
    expect(localStorage.getItem('gm-reg-mail')).toBeNull();
    expect(localStorage.getItem('gm-mug')).toBe('keep');
  });
  it('eggs reset also makes the cracked egg whole', async () => {
    localStorage.setItem('gm-egg-taps', '5');
    localStorage.setItem('gm-eggs', '{"a":"added"}');
    expect(await item('EGGS').reset!()).toBe('Eggs back to what the saves say.');
    expect(await item('HEARTS').reset!()).toBe('Hearts back to what the saves say.');
    expect(localStorage.getItem('gm-egg-taps')).toBeNull();
    expect(localStorage.getItem('gm-eggs')).toBeNull();
  });
  it('offers no way to write a game save', () => {
    expect(item('SAVES').set).toBeUndefined();
    expect(item('SAVES').clear).toBeUndefined();
    expect(item('SAVES').reset).toBeUndefined();
  });
});

describe('FLAGS backup and keys', () => {
  it('every kept key belongs to a backup section, so a data backup carries it too', () => {
    for (const k of BACKUP_KEYS) expect(sectionOfKey(k), k).toBeDefined();
  });
  it("the hint line's rate is the hint line's", () => {
    expect(readFileSync('src/desk/room/phone/hintBill.ts', 'utf8')).toContain(`HINT_CENTS_PER_MINUTE = ${HINT_CENTS_PER_MINUTE}`);
  });
  it('reads back its own file and refuses another', () => {
    const text = `FLAGS.BAK 1  (x)\r\n${JSON.stringify({ at: 5, local: { 'gm-eggs': '{}', 'gm-mug': 'no' }, ach: { unlocked: { a: 1 } } })}\r\n`;
    const b = parseBak(text)!;
    expect(b.at).toBe(5);
    expect(b.local).toEqual({ 'gm-eggs': '{}' }); // only its own keys
    expect(b.ach.unlocked).toEqual({ a: 1 });
    expect(parseBak('hello')).toBeUndefined();
    expect(parseBak(null)).toBeUndefined();
  });
  it('refuses a later format version and a clock offset a Date cannot hold', () => {
    const body = (local: object) => `${JSON.stringify({ at: 5, local, ach: {} })}\r\n`;
    expect(parseBak(`FLAGS.BAK 10\r\n${body({})}`)).toBeUndefined();
    expect(parseBak(`FLAGS.BAK 12  (x)\r\n${body({})}`)).toBeUndefined();
    expect(parseBak(`FLAGS.BAK 1\r\n${body({})}`)).toEqual({ at: 5, local: {}, ach: { unlocked: {}, progress: {}, sets: {} } });
    expect(parseBak(`FLAGS.BAK 1\r\n${body({ 'gm-desk-clock': '9e15' })}`)).toBeUndefined();
    expect(parseBak(`FLAGS.BAK 1\r\n${body({ 'gm-desk-clock': '86400000' })}`)!.local).toEqual({ 'gm-desk-clock': '86400000' });
  });
  it.each([
    null,
    { unlocked: [] },
    { unlocked: { badge: '11' } },
    { progress: { badge: { n: 2 } } },
    { sets: { counted: ['a', 2] } },
    { reset: { at: 1, hearts: 'a' } },
    { reset: { at: 1, highScores: { game: 2 } } },
  ])('rejects a damaged achievement field (%j)', (ach) => {
    expect(parseBak(`FLAGS.BAK 1\r\n${JSON.stringify({ at: 5, local: {}, ach })}\r\n`)).toBeUndefined();
  });
  it('reads achievement progress, sets and a reset from before high-score tables were recorded', () => {
    const ach = { unlocked: {}, progress: { p: { n: 2, of: 4 } }, sets: { p: ['a', 'b'] }, reset: { at: 9, hearts: [], eggs: [], best: 10, total: 20 } };
    expect(parseBak(`FLAGS.BAK 1\r\n${JSON.stringify({ at: 5, local: {}, ach })}\r\n`)?.ach).toEqual(ach);
  });
  it('help and BBS text fit 80 columns and carry the credits', () => {
    for (const l of [...FLAGS_HELP, ...FLAGS_DIZ, ...FLAGS_NFO]) expect(l.length).toBeLessThanOrEqual(79);
    expect(FLAGS_DIZ.at(-1)).toContain('Couriered by');
    expect(FLAGS_DIZ.length).toBeLessThanOrEqual(10);
  });
});

describe('FLAGS PLAYED', () => {
  it('rejects an unknown group and a count past the group', async () => {
    vi.stubGlobal('localStorage', memory());
    vi.stubGlobal('window', { dispatchEvent: () => true });
    await expect(item('PLAYED').set!(['NOPE', '1'])).rejects.toBeInstanceOf(FlagError);
    await expect(item('PLAYED').set!(['STARTERS', '99999'])).rejects.toBeInstanceOf(FlagError);
  });
});

describe('FLAGS list lines', () => {
  it('leaves a space between every name and its text, in one column', () => {
    const lines = ITEMS.map((i) => flagLine(i.id, 'x'));
    for (const [n, i] of ITEMS.entries()) expect(lines[n]).toMatch(new RegExp(`^  ${i.id} +x$`));
    expect(new Set(lines.map((l) => l.indexOf('x'))).size).toBe(1);
  });
  it('wraps a long text at its spaces, in the same column, inside 80 columns', () => {
    const text = 'STARTERS 0/106 played, 0 finished; SANDBOX 0/14 played, 0 finished; BIZARRE 0/12 played, 0 finished';
    const rows = flagLine('PLAYED', text).split('\n');
    expect(rows.length).toBe(2);
    for (const row of rows) expect(row.length).toBeLessThan(80);
    const column = flagLine('PLAYED', 'x').indexOf('x');
    expect(rows[1].slice(0, column).trim()).toBe('');
    expect(rows[1][column]).not.toBe(' ');
    expect(rows.map((r) => r.slice(column)).join(' ')).toBe(text);
  });
});

describe('FLAGS and the bonus games', () => {
  it.each(['SET', 'CLEAR', 'RESET'])('%s echoes a hidden name like an unknown name', async (verb) => {
    vi.stubGlobal('localStorage', memory());
    const output = async (name: string) => {
      const lines: string[] = [];
      await runFlags({ screen: { print: (t: string) => lines.push(t) } } as never, [verb, name]);
      return lines.join('');
    };
    for (const [hidden, unknown] of [
      ['bonus', 'bogus'],
      ['BoNuS', 'BoGuS'],
    ]) {
      const ordinary = await output(unknown);
      expect(ordinary).toContain(`Don't know "${unknown}"`);
      expect(await output(hidden)).toBe(ordinary.replace(unknown, hidden));
    }
  });

  it('does not explain how they open while none is revealed', async () => {
    vi.stubGlobal('localStorage', memory());
    vi.stubGlobal('window', { dispatchEvent: () => true });
    const lines: string[] = [];
    await runFlags({ screen: { print: (t: string) => lines.push(t) } } as never, ['SET', 'BONUS']);
    const text = lines.join('');
    expect(text).toContain('Don\'t know "BONUS"');
    expect(text).not.toMatch(/felt egg|tin heart/i);
  });
});

describe('FLAGS desk state (grades, courier, buddy, chicken, tour)', () => {
  let finished: string[] = [];
  beforeEach(() => {
    finished = [];
    vi.stubGlobal('localStorage', memory());
    vi.stubGlobal('window', { dispatchEvent: () => true });
    saveCourier({ mail: [], got: [], postcards: [], packages: [], welcomed: [], hosted: [] });
    localStorage.removeItem('gm-courier');
    vi.spyOn(achievementStore, 'loadAchievements').mockImplementation(async () => ({ unlocked: {}, progress: {}, sets: { finished } }));
    vi.spyOn(secretGames, 'secretsRevealed').mockResolvedValue(0);
  });
  afterEach(() => vi.restoreAllMocks());
  it('GRADES counts a finished Starter as an A, as the transcript does, and says so after a reset', async () => {
    const stage1 = courseScope('1');
    finished = [stage1[0]];
    expect(await item('GRADES').show()).toMatch(/^1 of .*GPA 4.*B or better vs needed 1:1\//);
    expect(await item('GRADES').reset!()).toContain('a finished Starter still counts as an A');
    expect(await item('GRADES').show()).toMatch(/^1 of /);
    finished = [];
    expect(await item('GRADES').show()).toMatch(/^0 of .*1:0\//);
  });
  it('grades the first n Starters of a stage, from none to all, and only that stage', async () => {
    const stage1 = courseScope('1');
    const stage2 = courseScope('2');
    await item('GRADES').set!(['2', '1', 'B']);
    for (let n = 0; n <= stage1.length; n++) {
      await item('GRADES').set!(['1', String(n), 'B']);
      const g = JSON.parse(localStorage.getItem('gm-course-grades') ?? '{}') as Record<string, string>;
      expect(stage1.filter((id) => g[id]).length).toBe(n);
      expect(stage2.filter((id) => g[id]).length).toBe(1);
    }
    expect(await item('GRADES').show()).toContain(`${stage1.length + 1} of`);
  });
  it('shows a middle tier: B counts toward a graduation, C does not', async () => {
    expect(await item('GRADES').set!(['1', '3', 'A'])).toContain('now have an A;');
    expect(await item('GRADES').set!(['1', '3', 'B'])).toContain('now have a B;');
    expect(await item('GRADES').show()).toMatch(/GPA 3[;,]/);
    expect(await item('GRADES').show()).toContain('1:3/');
    await item('GRADES').set!(['1', '3', 'C']);
    expect(await item('GRADES').show()).toContain('1:0/');
    expect(await item('GRADES').show()).toMatch(/GPA 2[;,]/);
    await item('GRADES').clear!(['1']);
    expect(await item('GRADES').show()).toContain('0 of');
    expect(withGrades({ a: 'A', b: 'B' }, ['a', 'b'], 1, 'C')).toEqual({ a: 'C' });
  });
  it('refuses a bad stage, count or grade in plain words', async () => {
    for (const bad of [[], ['9', '1'], ['1', '999'], ['1', 'x'], ['1', '1', 'F']]) await expect(item('GRADES').set!(bad)).rejects.toBeInstanceOf(FlagError);
    expect(parseGradeWord('b-')).toBe('B-');
  });
  it('puts 1 of 2 letters in the mail, then none, then all', async () => {
    await item('COURIER').set!(['MAIL', '1']);
    expect(await item('COURIER').show()).toContain('1 of 2 letters in the mail (1 unread)');
    await item('COURIER').set!(['MAIL', 'ALL']);
    expect(await item('COURIER').show()).toContain('2 of 2');
    await item('COURIER').clear!([]);
    expect(await item('COURIER').show()).toContain('0 of 2');
    await expect(item('COURIER').set!(['STAMPS', '1'])).rejects.toBeInstanceOf(FlagError);
    await expect(item('COURIER').set!(['MAIL', '3'])).rejects.toBeInstanceOf(FlagError);
    await item('COURIER').reset!();
    expect(localStorage.getItem('gm-courier')).toBeNull();
  });
  it('COURIER counts one postcard stamp in the singular', async () => {
    const c = loadCourier();
    c.postcards = [{ world: 0, here: true, stamps: [{ kind: 'sample-cd' }] }];
    expect(saveCourier(c)).toBe(true);
    expect(await item('COURIER').show()).toBe('0 of 2 letters in the mail (0 unread), 1 stamp');
    c.postcards[0].stamps.push({ kind: 'graduation' });
    expect(saveCourier(c)).toBe(true);
    expect(await item('COURIER').show()).toContain(', 2 stamps');
    await item('COURIER').reset!();
  });
  it.each([false, true])('RESET COURIER clears visit-only mail and stamps (storage blocked: %s)', async (blocked) => {
    expect(deliver('bbs-sandbox', '1994-11-06')).toBe(true);
    const persisted = localStorage.getItem('gm-courier');
    const c = loadCourier();
    c.postcards = [{ world: 0, here: true, stamps: [{ kind: 'sample-cd' }] }];
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Storage is full');
    });
    expect(saveCourier(c)).toBe(false);
    expect(deliver('bbs-sofa', '1994-11-07')).toBe(false);
    write.mockRestore();
    if (blocked)
      vi.spyOn(localStorage, 'removeItem').mockImplementation(() => {
        throw new Error('Storage is blocked');
      });
    const lines: string[] = [];
    await runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['RESET', 'COURIER']);
    expect(lines.join('')).toContain('Scoot has no mail, stamps, trips or home yet');
    expect(await item('COURIER').show()).toBe('0 of 2 letters in the mail (0 unread), 0 stamps');
    expect(loadCourier()).toEqual({ mail: [], got: [], postcards: [], packages: [], welcomed: [], hosted: [] });
    expect(localStorage.getItem('gm-courier')).toBe(blocked ? persisted : null);
  });
  it('FLAGS.BAK keeps visit-only Courier changes and /RESTORE puts them back after RESET', async () => {
    expect(deliver('bbs-sofa', '1994-11-07')).toBe(true);
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Storage is full');
    });
    expect(deliver('bbs-sandbox', '1994-11-08')).toBe(false);
    const expected = loadCourier();
    write.mockRestore();
    expect(JSON.parse(parseBak(await makeBak())!.local['gm-courier'])).toEqual(expected);
    const host = { screen: { print: () => undefined } } as never;
    await runFlags(host, ['/BACKUP']);
    await runFlags(host, ['RESET', 'COURIER']);
    expect(loadCourier().mail).toEqual([]);
    await runFlags(host, ['/RESTORE']);
    expect(loadCourier()).toEqual(expected);
    expect(JSON.parse(localStorage.getItem('gm-courier')!)).toEqual(expected);
  });
  it.each([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])('RESTORE replaces visit-only Courier state (backup has mail: %s, storage blocked: %s)', async (hasMail, blocked) => {
    if (hasMail) expect(deliver('bbs-sofa', '1994-11-07')).toBe(true);
    const expected = loadCourier();
    const backup = parseBak(await makeBak())!;
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Storage is full');
    });
    expect(deliver('bbs-sandbox', '1994-11-08')).toBe(false);
    if (!blocked) write.mockRestore();
    const changed = vi.spyOn(window, 'dispatchEvent');
    await restoreBak(backup);
    expect(loadCourier()).toEqual(expected);
    expect(localStorage.getItem('gm-courier')).toBe(hasMail ? backup.local['gm-courier'] : null);
    expect(changed.mock.calls.filter(([event]) => event.type === 'courier-changed')).toHaveLength(1);
  });
  it('buddy keeps its other fields when set quiet, chicken flips, tour day validates', async () => {
    localStorage.setItem('gm-desk-buddy', JSON.stringify({ met: true, helloDay: '2026-11-01' }));
    await item('BUDDY').set!(['quiet']);
    expect(await item('BUDDY').show()).toBe('quiet; met, last hello 2026-11-01');
    await expect(item('BUDDY').set!(['loud'])).rejects.toBeInstanceOf(FlagError);
    await item('BUDDY').reset!();
    expect(await item('BUDDY').show()).toBe('chatty; not met yet');
    await item('CHICKEN').set!(['lady']);
    expect(await item('CHICKEN').show()).toContain('Lady Regina');
    await item('CHICKEN').reset!();
    expect(await item('CHICKEN').show()).toBe('Sir Reginald');
    await item('TOUR').set!(['2026-10-01']);
    expect(await item('TOUR').show()).toBe('2026-10-01');
    await expect(item('TOUR').set!(['2026-13-40'])).rejects.toBeInstanceOf(FlagError);
    await item('TOUR').clear!([]);
    expect(await item('TOUR').show()).toBe('no visit recorded');
  });
  it('RESET GRADES also forgets the days the honors were earned', async () => {
    localStorage.setItem('gm-honors-dates', JSON.stringify({ x: '2026-01-02' }));
    await item('GRADES').reset!();
    expect(localStorage.getItem('gm-honors-dates')).toBeNull();
  });
  it('is in the backup, and RESET ALL reaches it; Specials point to their own program', () => {
    for (const k of ['gm-course-grades', 'gm-courier', 'gm-desk-buddy', 'gm-chicken', 'gm-tour-seen']) expect(BACKUP_KEYS).toContain(k);
    for (const id of ['GRADES', 'COURIER', 'BUDDY', 'CHICKEN', 'TOUR']) expect(item(id).reset, id).toBeDefined();
    expect(item('SPECIALS').elsewhere).toContain('SPECIALS.EXE');
  });
});

describe('FLAGS one step at a time (a single badge, part of a group, one bonus game, the mail halfway)', () => {
  const record = { unlocked: {} as Record<string, number>, progress: {} as Record<string, { n: number; of: number }>, sets: {} as Record<string, string[]> };
  beforeEach(() => {
    record.unlocked = {};
    record.progress = {};
    record.sets = {};
    vi.stubGlobal('localStorage', memory());
    vi.stubGlobal('window', { dispatchEvent: () => true });
    vi.spyOn(achievementStore, 'loadAchievements').mockImplementation(async () => structuredClone(record));
    vi.spyOn(achievementStore, 'replaceAchievements').mockImplementation(async (next) => void Object.assign(record, structuredClone(next)));
    vi.spyOn(goals, 'refreshGoals').mockResolvedValue();
  });
  afterEach(() => vi.restoreAllMocks());

  it('refuses a backup with an out-of-range heart reset date and preserves local progress', async () => {
    const ach = { reset: { at: 9e15, hearts: ['game-a'] } };
    await writeBak(`FLAGS.BAK 1\r\n${JSON.stringify({ at: 5, local: {}, ach })}\r\n`);
    record.unlocked['desk-achieve'] = 11;
    localStorage.setItem('gm-hint-phone-bill', '120000');
    const lines: string[] = [];

    await runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, ['/RESTORE']);

    expect(lines.join('')).toContain('FLAGS.BAK exists but is unreadable.');
    expect(achievementStore.replaceAchievements).not.toHaveBeenCalled();
    expect(record.unlocked).toEqual({ 'desk-achieve': 11 });
    expect(localStorage.getItem('gm-hint-phone-bill')).toBe('120000');
  });

  it.each([
    [9000000000000000, 'unknown date'],
    [-9000000000000000, 'unknown date'],
    [0, new Date(0).toLocaleString('en-US')],
    [1798761600000, new Date(1798761600000).toLocaleString('en-US')],
  ])('lists and restores a backup dated %s without losing its bill or badges', async (at, label) => {
    record.unlocked['desk-achieve'] = 11;
    const expected = structuredClone(record);
    localStorage.setItem('gm-hint-phone-bill', '120000');
    await writeBak(await makeBak(at));
    localStorage.setItem('gm-hint-phone-bill', '60000');
    record.unlocked = {};
    for (const entry of ITEMS) vi.spyOn(entry, 'show').mockResolvedValue(undefined);
    const lines: string[] = [];
    const host = { screen: { print: (line: string) => lines.push(line) } } as never;

    await runFlags(host, []);

    expect(lines.join('')).toContain(`FLAGS.BAK holds a backup from ${label}.`);
    expect(lines.join('')).not.toContain('Invalid Date');
    expect(localStorage.getItem('gm-hint-phone-bill')).toBe('60000');
    expect(record.unlocked).toEqual({});
    lines.length = 0;

    await runFlags(host, ['/RESTORE']);

    expect(lines.join('')).toContain(`Restored from FLAGS.BAK (${label}).`);
    expect(lines.join('')).not.toContain('Invalid Date');
    expect(localStorage.getItem('gm-hint-phone-bill')).toBe('120000');
    expect(record).toEqual(expected);
  });

  it.each([
    { name: 'listing', args: [], label: /FLAGS\.BAK holds a backup from (.+)\./ },
    { name: 'restore receipt', args: ['/RESTORE'], label: /Restored from FLAGS\.BAK \((.+)\)\./ },
  ])('distinguishes 1 BC from AD 1 in the $name', async ({ args, label }) => {
    vi.stubEnv('TZ', 'UTC');
    try {
      for (const entry of ITEMS) vi.spyOn(entry, 'show').mockResolvedValue(undefined);
      const labels: string[] = [];
      for (const at of [-62167219200000, -62135596800000]) {
        await writeBak(await makeBak(at));
        const lines: string[] = [];
        await runFlags({ screen: { print: (line: string) => lines.push(line) } } as never, args);
        const match = lines.join('').match(label);
        expect(match).not.toBeNull();
        labels.push(match![1]);
      }
      expect(labels[0]).not.toBe(labels[1]);
      expect(labels).toEqual(['1/1/1 BC, 12:00:00 AM', '1/1/1, 12:00:00 AM']);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('counts and clears a restored epoch badge while refusing to clear an absent badge', async () => {
    await writeBak(`FLAGS.BAK 1\r\n${JSON.stringify({ at: 0, local: {}, ach: { unlocked: { 'desk-achieve': 0 } } })}`);
    await runFlags({ screen: { print: () => undefined } } as never, ['/RESTORE']);
    expect(await item('ACH').show()).toBe(`1 of ${ACHIEVEMENTS.length} earned`);
    await expect(item('ACH').clear!(['desk-gm'])).rejects.toThrow('was not earned');
    expect(record.unlocked).toEqual({ 'desk-achieve': 0 });
    expect(await item('ACH').clear!(['desk-achieve'])).toContain('taken back');
    expect(await item('ACH').show()).toBe(`0 of ${ACHIEVEMENTS.length} earned`);
  });

  it('SET ACH earns one badge and CLEAR ACH takes back one partly done, leaving the others', async () => {
    const [a, b] = ACHIEVEMENTS;
    record.progress[b.id] = { n: 1, of: 3 };
    expect(await item('ACH').set!([a.id])).toContain(`${a.id} earned`);
    expect(await item('ACH').show()).toMatch(new RegExp(`^1 of ${ACHIEVEMENTS.length} earned`));
    expect(record.progress[b.id]).toEqual({ n: 1, of: 3 });
    expect(await item('ACH').clear!([b.id])).toContain('taken back');
    expect(record.progress[b.id]).toBeUndefined();
    expect(record.unlocked[a.id]).toBeTypeOf('number');
    await expect(item('ACH').clear!([b.id])).rejects.toBeInstanceOf(FlagError);
    await expect(item('ACH').set!(['no-such-badge'])).rejects.toBeInstanceOf(FlagError);
  });

  it('PLAYED counts the first n of a group, then n finished with DONE, and leaves other groups alone', async () => {
    const starter = (id: string) => ({ id, title: id, kind: 'gameware', path: `${id}/`, gam: 'A.GAM', original: {}, series: 'starter' });
    vi.spyOn(files, 'loadGameList').mockResolvedValue([starter('s1'), starter('s2'), starter('s3')] as never);
    record.sets.played = ['other'];
    for (let n = 0; n <= 3; n++) {
      await item('PLAYED').set!(['STARTERS', String(n)]);
      expect(record.sets.played.filter((id) => id !== 'other')).toEqual(['s1', 's2', 's3'].slice(0, n));
      expect(record.sets.played).toContain('other');
      expect(await item('PLAYED').show()).toContain(`STARTERS ${n}/3 played, 0 finished`);
    }
    await item('PLAYED').set!(['STARTERS', '2', 'DONE']);
    expect(await item('PLAYED').show()).toContain('STARTERS 2/3 played, 2 finished');
    await item('PLAYED').reset!();
    expect(await item('PLAYED').show()).toContain('STARTERS 0/3 played, 0 finished');
    expect(record.sets.played).toEqual(['other']);
  });

  it.each([
    [0, undefined],
    [1, 'Revealed by felt eggs.'],
    [2, 'Revealed by tin hearts.'],
    [3, 'Revealed by felt eggs and tin hearts.'],
  ] as const)('BONUS reports only the discoveries already made with gate bits %i', async (bits, expected) => {
    vi.spyOn(secretGames, 'secretsRevealed').mockResolvedValue(bits);
    expect(await item('BONUS').show()).toBe(expected);
    for (const verb of ['SET', 'CLEAR', 'RESET']) {
      const lines: string[] = [];
      await runFlags({ screen: { print: (text: string) => lines.push(text) } } as never, [verb, 'BONUS']);
      expect(lines.join('')).not.toMatch(/felt egg|tin heart|SET EGGS|SET HEARTS/i);
    }
  });

  it('MAIL shows an envelope delivered before its reply is saved', async () => {
    expect(await item('MAIL').show()).toBe('no card sent');
    localStorage.setItem('gm-reg-mail', '{}');
    expect(await item('MAIL').show()).toBe('no reply; envelope delivered');
    localStorage.setItem('gm-reg-reply', '{}');
    expect(await item('MAIL').show()).toBe('reply saved; envelope delivered');
  });
});
