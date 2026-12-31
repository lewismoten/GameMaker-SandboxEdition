// whatsNew.ts: which steps are new since a day, the cap, damaged values, and the stored date.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAPTERS } from './chapters/index';
import type { Chapter, TourStep } from './steps';
import { isDay, readSeen, SEEN_KEY, seenOnFirstVisit, writeSeen } from './seenDay';
import { MAX_NEW_STEPS, newChapters, whatsNew } from './whatsNew';

const step = (id: string, since?: string) => ({ id, since }) as TourStep;
const chapter = (id: string, steps: TourStep[]) => ({ id, steps }) as unknown as Chapter;

describe('whatsNew', () => {
  const chapters = [
    chapter('a', [step('a1'), step('a2', '2026-11-01'), step('a3', '2026-11-05')]),
    chapter('b', [step('b1', '2026-11-05'), step('b2', '2026-10-01')]),
  ];
  it('offers only steps after the last visit, newest first', () => {
    expect(whatsNew('2026-10-15', chapters).map((n) => n.step.id)).toEqual(['a3', 'b1', 'a2']);
  });
  it('offers equal-day steps once for legacy dates and ignores missing or damaged dates', () => {
    expect(whatsNew('2026-11-05', chapters).map((n) => n.step.id)).toEqual(['a3', 'b1']);
    expect(whatsNew(null, chapters)).toEqual([]);
    expect(whatsNew('yesterday', chapters)).toEqual([]);
  });
  it('offers the afternoon addition after a morning build on the same UTC day', () => {
    expect(whatsNew('2026-11-05|a3', chapters).map((n) => n.step.id)).toEqual(['b1']);
  });
  it('stops at the cap', () => {
    const many = [
      chapter(
        'c',
        Array.from({ length: 12 }, (_, i) => step(`s${i}`, '2026-11-05')),
      ),
    ];
    expect(whatsNew('2026-01-01', many)).toHaveLength(MAX_NEW_STEPS);
    expect(whatsNew('2026-01-01', many, 3)).toHaveLength(3);
  });
});

describe('the real tour', () => {
  it('tags the six steps of 2026-11-05', () => {
    const ids = whatsNew('2026-11-04', CHAPTERS, 99)
      .filter((n) => n.step.since === '2026-11-05')
      .map((n) => n.step.id);
    expect(ids).toHaveLength(6);
    expect(ids).toContain('home-how-do-i');
  });
  it('tags the four steps of 2026-12-02', () => {
    const ids = whatsNew('2026-12-01')
      .filter((n) => n.step.since === '2026-12-02')
      .map((n) => n.step.id);
    expect(ids.sort()).toEqual(['desk-buddy', 'desk-machine', 'home-tag', 'home-transcript']);
  });
  it('has no steps tagged between December 2 and December 31', () => {
    const unexpected = whatsNew('2026-12-01', CHAPTERS, Infinity).filter((n) => n.step.since! > '2026-12-02' && n.step.since! < '2026-12-31');
    expect(unexpected.map((n) => [n.step.id, n.step.since])).toEqual([]);
  });
  it("tags the block editor's Uses tab on 2026-12-31", () => {
    expect(whatsNew('2026-12-30').map((n) => n.step.id)).toEqual(['edit-blocks-uses']);
  });
  it('gives every since a real day that is not in the future', () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const c of CHAPTERS) for (const s of c.steps) if (s.since !== undefined) expect(isDay(s.since) && s.since <= today, `${c.id}/${s.id}`).toBe(true);
  });
});

describe('newChapters', () => {
  it('keeps the opening, the view change before a new step, the new step and the goodbye', () => {
    const ch = {
      id: 'x',
      steps: [
        { id: 'hi', action: 'enter' },
        { id: 'old' },
        { id: 'go1', go: { hash: '#/a' } },
        { id: 'mid' },
        { id: 'new1', since: '2026-11-05' },
        { id: 'bye', action: 'exit' },
      ],
    } as unknown as Chapter;
    const out = newChapters(whatsNew('2026-11-01', [ch]), [ch]);
    expect(out).toHaveLength(1);
    expect(out[0].steps.map((s) => s.id)).toEqual(['hi', 'go1', 'new1', 'bye']);
  });
  it('plays something for every chapter with news in the real tour', () => {
    expect(
      newChapters(whatsNew('2026-11-04', CHAPTERS, 99))
        .map((c) => c.id)
        .sort(),
    ).toEqual(['desk', 'edit-around', 'edit-blocks', 'home']);
  });
});

describe('the stored date', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), clear: () => m.clear() });
  });
  it('round-trips a day and ignores a damaged value', () => {
    expect(readSeen()).toBeNull();
    expect(writeSeen('2026-11-02')).toBe(true);
    expect(readSeen()).toBe('2026-11-02');
    localStorage.setItem(SEEN_KEY, '2026-13-45');
    expect(readSeen()).toBeNull();
  });
  it('records all published steps on first visit and keeps the watermark after', () => {
    expect(seenOnFirstVisit()).toBeNull();
    const dated = CHAPTERS.flatMap((c) => c.steps).filter((s) => isDay(s.since));
    const day = dated
      .map((s) => s.since!)
      .sort()
      .at(-1);
    const [storedDay, ids] = readSeen()!.split('|');
    expect(storedDay).toBe(day);
    expect(ids.split(',').sort()).toEqual(
      dated
        .filter((s) => s.since === day)
        .map((s) => s.id)
        .sort(),
    );
    expect(whatsNew(readSeen())).toEqual([]);
    writeSeen('2026-11-02');
    expect(seenOnFirstVisit()).toBe('2026-11-02');
    expect(readSeen()).toBe('2026-11-02');
  });
});
