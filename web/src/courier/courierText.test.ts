// A letter's date is the PC's day (December 1994, as DATE shows) and both faces show it the same:
// SCOOT.EXE's screen and Scoot's card both format it with letterDate.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EMPTY, letterDate, mailDay, stampRows } from './courierText';
import { addStamp, deliver, loadCourier, COURIER_KEY } from './courierStore';
import { makeCourierId } from './courierId';
import { sendScoot } from './trips';
import { STAMP_WORDS } from './tables';
import { runScootExe } from './scootExe';
import * as stamps from './stamps';
import type { Ui } from '../retro/text/textUi';

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

/** SCOOT.EXE's screen as text, after the keys given (then Esc). */
async function exeText(keys: string[], beforeExit?: () => Promise<void>): Promise<string> {
  const rows: string[] = [];
  const screen = {
    cursorVisible: true,
    gameMakerColors: () => {},
    resetPalette: () => {},
    clear: () => {},
    fill: () => {},
    window: () => {},
    write: (_x: number, _y: number, _a: number, text: string | Uint8Array) => rows.push(typeof text === 'string' ? text : String.fromCharCode(...text)),
  };
  const queue = [...keys, 'Escape'];
  let shown = '';
  const ui = {
    screen,
    keys: {
      next: async () => {
        shown += rows.join('\n') + '\n';
        rows.length = 0;
        if (queue.length === 1 && beforeExit) {
          await beforeExit();
          shown += rows.join('\n');
        }
        return { key: queue.shift() ?? 'Escape' };
      },
    },
  } as unknown as Ui;
  await runScootExe(ui);
  return shown;
}

describe('a letter’s date', () => {
  it('is the PC’s December 1994 day, not the real year', () => {
    expect(mailDay(new Date(2026, 10, 7, 12))).toBe('1994-12-07');
    expect(mailDay()).toMatch(/^1994-12-\d\d$/);
    expect(letterDate('1994-12-07')).toBe('12-07-94');
  });

  it('SCOOT.EXE shows it as letterDate does, in the list and the open letter', async () => {
    deliver('bbs-sofa', '1994-12-07');
    expect(await exeText([])).toContain('12-07-94');
    expect(await exeText(['Enter'])).toContain('Date: 12-07-94');
  });

  it('the card formats it with the same letterDate (and no other date code)', () => {
    const card = readFileSync(resolve(__dirname, '../desk/buddy/courierCard.ts'), 'utf8');
    expect(card).toContain('letterDate(item.day)');
    expect(card).toContain('letterDate(m.day)');
    for (const src of [card, readFileSync(resolve(__dirname, 'scootExe.ts'), 'utf8')]) expect(src).not.toMatch(/toLocaleDateString|getFullYear|new Date\(/);
  });
});

describe('stamps in SCOOT.EXE', () => {
  it('two to a row, a catalog game by its title, a long name cut to fit', () => {
    const p = { world: 0, stamps: [{ kind: 'sample-cd' as const }, { kind: 'game' as const, game: 'g' }, { kind: 'mystery' as const }] };
    const rows = stampRows(p, (id) => (id === 'g' ? 'A Very Long Title That Goes On And On Past The Column' : undefined), 72);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatch(/^ {2}Sample CD +A Very Long Title.*\.$/);
    expect(rows[1].trim()).toBe(STAMP_WORDS.mystery);
    for (const r of rows) expect(r.length).toBeLessThanOrEqual(72);
    expect(stampRows(p, () => undefined, 72)[0]).toContain('A game');
  });

  it('updates the idle Postcards screen when catalog titles arrive', async () => {
    addStamp({ kind: 'game', game: 'snow' });
    let finish!: (title: (id: string) => string | undefined) => void;
    const pending = new Promise<(id: string) => string | undefined>((resolve) => {
      finish = resolve;
    });
    const lookup = vi.spyOn(stamps, 'catalogTitles').mockReturnValue(pending);
    try {
      const shown = await exeText(['ArrowRight'], async () => {
        finish(() => 'Snow Day');
        await pending;
      });
      expect(shown).toContain('A game');
      expect(shown).toContain('Snow Day');
    } finally {
      lookup.mockRestore();
    }
  });

  it('the Postcards section lists them, and a long rack scrolls with the arrows', async () => {
    addStamp({ kind: 'sample-cd' }, () => 0);
    addStamp({ kind: 'graduation' }, () => 0);
    addStamp({ kind: 'mystery' }, () => 0);
    const shown = await exeText(['ArrowRight']);
    for (const w of Object.values(STAMP_WORDS)) expect(shown).toContain(w);
    expect(shown).not.toContain('Scroll');
    for (let i = 0; i < 40; i++) addStamp({ kind: 'game', game: `g${i}` }, () => 0);
    expect(await exeText(['ArrowRight'])).toContain('Scroll');
  });
});

/** Catches the browser download a trip file makes; returns the names saved. */
function catchDownloads(): string[] {
  const saved: string[] = [];
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
  vi.stubGlobal('document', {
    body: { append: () => {} },
    createElement: () => {
      const a = { download: '', href: '', click: () => saved.push(a.download), remove: () => {} };
      return a;
    },
  });
  return saved;
}

/** Makes every storage write fail until the returned function is called. */
function failWrites(): () => void {
  const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  return () => write.mockRestore();
}

describe('SCOOT.EXE trips', () => {
  it('Setup sends Scoot on a trip as SCOOT.SCT and then offers Call Scoot home', async () => {
    const saved = catchDownloads();
    const left = ['ArrowLeft'];
    const before = await exeText(left);
    expect(before).toContain('Send Scoot on a trip (saves SCOOT.SCT)');
    expect(before).toContain('Scoot is back / a visitor arrived (opens SCOOT.SCT)');
    const after = await exeText([...left, 'ArrowDown', 'Enter']);
    expect(saved).toEqual(['SCOOT.SCT']);
    expect(after).toContain('Scoot packed its satchel');
    expect(after).toContain('Call Scoot home');
  });

  it('reports a failed Enter departure and permits retry', async () => {
    const saved = catchDownloads();
    const keys = ['ArrowLeft', 'ArrowDown', 'Enter'];
    const restore = failWrites();
    const failed = await exeText(keys);
    restore();
    expect(failed).toMatch(/could not be saved.*Try again/);
    expect(failed).not.toContain('Scoot packed its satchel');
    expect(failed).not.toContain('Call Scoot home');
    expect(saved).toEqual([]);
    expect(stored.size).toBe(0);
    const retried = await exeText(keys);
    expect(retried).toContain('Scoot packed its satchel');
    expect(saved).toEqual(['SCOOT.SCT']);
  });

  it('reports a visitor that could not leave, and lets it leave on retry', async () => {
    const saved = catchDownloads();
    stored.set(COURIER_KEY, JSON.stringify({ visitor: { trip: makeCourierId(), home: makeCourierId(), world: 0, postcards: [] } }));
    // Setup with a visitor: Quiet, Send, Open, Send the visitor home
    const keys = ['ArrowLeft', 'ArrowUp', 'Enter'];
    const restore = failWrites();
    const failed = await exeText(keys);
    restore();
    expect(failed).toMatch(/could not be saved.*Try again/);
    expect(failed).not.toContain('The visitor is on its way home');
    expect(saved).toEqual([]);
    expect(loadCourier().visitor).toBeDefined();
    expect(await exeText(keys)).toContain('The visitor is on its way home');
    expect(saved).toEqual(['SCOOT.SCT']);
    expect(loadCourier().visitor).toBeUndefined();
  });

  it('reports a failed Call Scoot home and keeps Scoot on its trip until a retry works', async () => {
    catchDownloads();
    sendScoot();
    // Setup on a trip: Quiet, Open, Call Scoot home
    const keys = ['ArrowLeft', 'ArrowUp', 'Enter'];
    const restore = failWrites();
    const failed = await exeText(keys);
    restore();
    expect(failed).toMatch(/could not be saved.*Try again/);
    expect(failed).not.toContain('Scoot is home');
    expect(loadCourier().out).toBeDefined();
    expect(await exeText(keys)).toContain('Scoot is home');
    expect(loadCourier().out).toBeUndefined();
  });
});

describe('the empty Postcards help', () => {
  it('names both ways to a first stamp: a game finished, or your own game played once', () => {
    expect(EMPTY.Postcards).toContain('played to its end');
    expect(EMPTY.Postcards).toContain('a game of your own the first time it is played');
  });
});
