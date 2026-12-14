// Scoot's card's trip buttons when storage refuses the write: the card says so, shows it and
// announces it, nothing is saved, and the same button works once storage does.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDoc, FakeEl } from '../../../test/fakeDom';
import { COURIER_KEY, loadCourier } from '../../courier/courierStore';
import { makeCourierId } from '../../courier/courierId';
import { sendScoot } from '../../courier/trips';
import { courierCard } from './courierCard';

const stored = new Map<string, string>();
const saved: string[] = [];
let doc: FakeDoc;

beforeEach(() => {
  stored.clear();
  saved.length = 0;
  doc = new FakeDoc();
  const create = doc.createElement.bind(doc);
  doc.createElement = (tag: string) => {
    const el = create(tag);
    // a trip file's download link
    if (tag === 'a') Object.assign(el, { click: () => saved.push((el as unknown as { download: string }).download) });
    return el;
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('removeEventListener', () => {});
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Every element under `el`, itself first. */
const all = (el: FakeEl): FakeEl[] => [el, ...el.children.flatMap(all)];
/** The text an element shows. */
const text = (el: FakeEl): string => el.textContent + el.children.map(text).join('');
/** The card's visible status line and its screen-reader announcement. */
const status = (el: FakeEl) => ({
  shown: text(all(el).find((e) => e.className === 'courier-said')!),
  spoken: all(el).find((e) => e.attrs.role === 'status')!.textContent,
});

/** Opens Setup and presses the trip button labeled `words`. */
async function press(el: FakeEl, words: string): Promise<void> {
  all(el)
    .find((e) => e.attrs.role === 'tab' && text(e) === 'Setup')!
    .fire('click');
  const button = all(el).find((e) => e.tag === 'button' && text(e) === words);
  expect(button, words).toBeDefined();
  button!.fire('click');
  await new Promise((r) => setTimeout(r));
}

function failWrites(): () => void {
  const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  return () => write.mockRestore();
}

describe('Scoot’s card trips when storage is full', () => {
  it('says a departure was not saved, shows and announces it, and sends Scoot on retry', async () => {
    const el = courierCard(doc.createElement('div') as unknown as HTMLElement).el as unknown as FakeEl;
    const restore = failWrites();
    await press(el, 'Send Scoot on a trip');
    restore();
    expect(status(el).shown).toMatch(/could not be saved.*Try again/);
    expect(status(el).spoken).toBe(status(el).shown);
    expect(saved).toEqual([]);
    expect(stored.size).toBe(0);
    await press(el, 'Send Scoot on a trip');
    expect(status(el).shown).toContain('Scoot packed its satchel');
    expect(saved).toEqual(['SCOOT.SCT']);
  });

  it('says a visitor could not leave, keeps it, and sends it home on retry', async () => {
    stored.set(COURIER_KEY, JSON.stringify({ visitor: { trip: makeCourierId(), home: makeCourierId(), world: 0, postcards: [] } }));
    const el = courierCard(doc.createElement('div') as unknown as HTMLElement).el as unknown as FakeEl;
    const restore = failWrites();
    await press(el, 'Send the visitor home');
    restore();
    expect(status(el).shown).toMatch(/could not be saved.*Try again/);
    expect(status(el).spoken).toBe(status(el).shown);
    expect(saved).toEqual([]);
    expect(loadCourier().visitor).toBeDefined();
    await press(el, 'Send the visitor home');
    expect(status(el).shown).toContain('The visitor is on its way home');
    expect(saved).toEqual(['SCOOT.SCT']);
    expect(loadCourier().visitor).toBeUndefined();
  });

  it('says Scoot could not be called home, keeps the trip, and calls it home on retry', async () => {
    sendScoot();
    const el = courierCard(doc.createElement('div') as unknown as HTMLElement).el as unknown as FakeEl;
    const restore = failWrites();
    await press(el, 'Call Scoot home');
    restore();
    expect(status(el).shown).toMatch(/could not be saved.*Try again/);
    expect(status(el).spoken).toBe(status(el).shown);
    expect(loadCourier().out).toBeDefined();
    await press(el, 'Call Scoot home');
    expect(status(el).shown).toContain('Scoot is home');
    expect(loadCourier().out).toBeUndefined();
  });
});

describe('Scoot’s card tabs', () => {
  it('move with ←→ (wrapping), Home and End, and keep one Tab stop', () => {
    const el = courierCard(doc.createElement('div') as unknown as HTMLElement).el as unknown as FakeEl;
    const list = all(el).find((e) => e.attrs.role === 'tablist')!;
    const selected = () => all(el).find((e) => e.attrs.role === 'tab' && e.attrs['aria-selected'] === 'true')!;
    const press = (key: string) => {
      list.fire('keydown', { key });
      return text(selected());
    };
    expect(text(selected())).toBe('Mail');
    expect(press('ArrowLeft')).toBe('Setup');
    expect(press('ArrowRight')).toBe('Mail');
    expect(press('End')).toBe('Setup');
    expect(press('Home')).toBe('Mail');
    expect(doc.activeElement).toBe(selected());
    expect(all(el).filter((e) => e.attrs.role === 'tab' && (e as unknown as HTMLElement).tabIndex === 0)).toHaveLength(1);
  });
});
