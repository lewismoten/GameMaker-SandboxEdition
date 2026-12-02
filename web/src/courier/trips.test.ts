// Scoot's trips, with two screens' storage swapped in turn: sent from A, visiting B (which stamps
// its own postcard and the visitor's), sent home, welcomed at A with a postcard from B's world; a
// capsule A wrote, a replayed capsule and a bad one are refused with nothing written; the home
// postcard never travels; a secret game reaches the visitor's postcard only as the mystery stamp.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addStamp, loadCourier, COURIER_KEY } from './courierStore';
import { decodeCapsule, encodeCapsule, gameHash } from './capsule';
import { isCourierId } from './courierId';
import { callHome, receive, sendScoot, sendVisitorHome } from './trips';
import { arrivalText } from './courierText';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const screens = { A: new Map<string, string>(), B: new Map<string, string>(), C: new Map<string, string>() };
let on = screens.A;
const at = (s: keyof typeof screens) => (on = screens[s]);
beforeEach(() => {
  for (const m of Object.values(screens)) m.clear();
  at('A');
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => on.get(k) ?? null,
    setItem: (k: string, v: string) => on.set(k, v),
    removeItem: (k: string) => on.delete(k),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const byHash = new Map(['snowbound'].map((id) => [gameHash(id), id]));
const game = (h: number) => byHash.get(h);
const stored = () => on.get(COURIER_KEY);
/** A departure's capsule; fails the test when the departure saved nothing. */
const trip = (d: Uint8Array | 'storage' | undefined): Uint8Array => {
  if (!(d instanceof Uint8Array)) throw new Error(`no capsule: ${d}`);
  return d;
};
const failWrites = () =>
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });

describe('trips', () => {
  it('keeps a failed arrival retryable before and after reload', async () => {
    const out = trip(sendScoot());
    const a = loadCourier();
    at('B');
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    expect(receive(out, game)).toEqual({ kind: 'refused', why: 'storage' });
    expect(arrivalText(receive(out, game))).toMatch(/keep.*file.*try again/i);
    expect(loadCourier().visitor).toBeUndefined();
    expect(loadCourier().hosted).toEqual([]);
    vi.resetModules();
    const reloaded = await import('./trips');
    const store = await import('./courierStore');
    expect(store.loadCourier().visitor).toBeUndefined();
    write.mockRestore();
    expect(reloaded.receive(out, game)).toEqual({ kind: 'visitor', world: a.home!.world });
    expect(store.loadCourier().hosted).toEqual([a.out]);
    expect(reloaded.receive(out, game)).toEqual({ kind: 'refused', why: 'replay' });
  });

  it('keeps a failed homecoming retryable before and after reload', async () => {
    // A fresh module also discards any other test's visit-only storage fallback.
    vi.resetModules();
    const trips = await import('./trips');
    const store = await import('./courierStore');
    const out = trip(trips.sendScoot());
    const a = store.loadCourier();
    at('B');
    trips.receive(out, game);
    store.addStamp({ kind: 'sample-cd' });
    const b = store.loadCourier();
    const back = trip(trips.sendVisitorHome());
    at('A');
    const before = stored();
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    expect(trips.receive(back, game)).toEqual({ kind: 'refused', why: 'storage' });
    expect(store.loadCourier().out).toBe(a.out);
    expect(store.loadCourier().welcomed).toEqual([]);
    expect(store.loadCourier().postcards).toEqual([]);
    expect(stored()).toBe(before);
    vi.resetModules();
    const reloaded = await import('./trips');
    const reloadedStore = await import('./courierStore');
    expect(reloadedStore.loadCourier().out).toBe(a.out);
    write.mockRestore();
    expect(reloaded.receive(back, game)).toEqual({ kind: 'home', postcards: 1 });
    expect(reloadedStore.loadCourier().out).toBeUndefined();
    expect(reloadedStore.loadCourier().postcards).toEqual([{ world: b.home!.world, from: b.home!.id, stamps: [{ kind: 'sample-cd' }] }]);
    expect(reloaded.receive(back, game)).toEqual({ kind: 'refused', why: 'replay' });
  });

  it('withholds the first departure when storage is full', () => {
    const write = vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    expect(sendScoot()).toBe('storage');
    expect(loadCourier().out).toBeUndefined();
    expect(stored()).toBeUndefined();
    write.mockRestore();
    expect(decodeCapsule(trip(sendScoot()), game).home).toBe(loadCourier().home!.id);
  });

  it('keeps the visitor when its departure cannot be saved, and lets it leave on retry', () => {
    const out = trip(sendScoot());
    at('B');
    receive(out, game);
    const write = failWrites();
    expect(sendVisitorHome()).toBe('storage');
    expect(loadCourier().visitor?.trip).toBe(decodeCapsule(out, game).trip);
    write.mockRestore();
    expect(decodeCapsule(trip(sendVisitorHome()), game).trip).toBe(decodeCapsule(out, game).trip);
    expect(loadCourier().visitor).toBeUndefined();
  });

  it('keeps Scoot on its trip when Call Scoot home cannot be saved, and calls it home on retry', () => {
    trip(sendScoot());
    const write = failWrites();
    expect(callHome()).toBe(false);
    expect(loadCourier().out).toBeDefined();
    write.mockRestore();
    expect(callHome()).toBe(true);
    expect(loadCourier().out).toBeUndefined();
  });

  it('goes A to B and home, bringing a postcard from B’s world with what was played there', () => {
    addStamp({ kind: 'game', game: 'snowbound' });
    const out = trip(sendScoot());
    const a = loadCourier();
    expect(isCourierId(a.out)).toBe(true);
    expect(isCourierId(a.home!.id)).toBe(true);
    expect(decodeCapsule(out, game).postcards).toEqual([]); // the home postcard never travels

    at('B');
    expect(receive(out, game)).toEqual({ kind: 'visitor', world: a.home!.world });
    addStamp({ kind: 'sample-cd' });
    const b = loadCourier();
    expect(b.postcards).toEqual([{ world: b.home!.world, here: true, stamps: [{ kind: 'sample-cd' }] }]);
    expect(b.visitor!.postcards).toEqual([{ from: b.home!.id, world: b.home!.world, stamps: [{ kind: 'sample-cd' }] }]);
    const back = trip(sendVisitorHome());
    expect(loadCourier().visitor).toBeUndefined();

    at('A');
    expect(receive(back, game)).toEqual({ kind: 'home', postcards: 1 });
    const home = loadCourier();
    expect(home.out).toBeUndefined();
    expect(home.postcards).toEqual([
      { world: a.home!.world, here: true, stamps: [{ kind: 'game', game: 'snowbound' }] },
      { world: b.home!.world, from: b.home!.id, stamps: [{ kind: 'sample-cd' }] },
    ]);
  });

  it('refuses a capsule this screen wrote, politely, writing nothing', () => {
    const out = trip(sendScoot());
    const before = stored();
    expect(receive(out, game)).toEqual({ kind: 'refused', why: 'mine' });
    expect(stored()).toBe(before);
    at('B');
    receive(out, game);
    const leaving = trip(sendVisitorHome());
    expect(receive(leaving, game)).toEqual({ kind: 'refused', why: 'mine' });
  });

  it('keeps the latest 64 homecomings and visits on disk', () => {
    const trips = [];
    for (let i = 0; i < 65; i++) {
      const out = trip(sendScoot());
      at('B');
      expect(receive(out, game).kind).toBe('visitor');
      const back = trip(sendVisitorHome());
      at('A');
      expect(receive(back, game).kind).toBe('home');
      trips.push({ id: decodeCapsule(out, game).trip, out, back });
    }
    const retained = trips.slice(1).map((t) => t.id);
    expect(JSON.parse(stored()!) as unknown).toMatchObject({ welcomed: retained });
    expect(receive(trips[1].back, game)).toEqual({ kind: 'refused', why: 'replay' });
    expect(receive(trips[0].back, game).kind).toBe('home');
    at('B');
    expect(JSON.parse(stored()!) as unknown).toMatchObject({ hosted: retained });
    expect(receive(trips[1].out, game)).toEqual({ kind: 'refused', why: 'replay' });
    expect(receive(trips[0].out, game).kind).toBe('visitor');
  });

  it('counts a trip once: no second visit and no second homecoming', () => {
    const out = trip(sendScoot());
    at('B');
    receive(out, game);
    expect(receive(out, game)).toEqual({ kind: 'refused', why: 'replay' });
    addStamp({ kind: 'graduation' });
    const back = trip(sendVisitorHome());
    const before = stored();
    expect(receive(out, game)).toEqual({ kind: 'refused', why: 'replay' });
    expect(stored()).toBe(before);
    at('A');
    receive(back, game);
    const once = stored();
    expect(receive(back, game)).toEqual({ kind: 'refused', why: 'replay' });
    expect(stored()).toBe(once);
  });

  it('hosts one visitor at a time', () => {
    const fromA = trip(sendScoot());
    at('C');
    const fromC = trip(sendScoot());
    at('B');
    receive(fromA, game);
    expect(receive(fromC, game)).toEqual({ kind: 'refused', why: 'busy' });
  });

  it('refuses a damaged capsule with nothing written', () => {
    const out = trip(sendScoot());
    at('B');
    addStamp({ kind: 'mystery' });
    const before = stored();
    const bad = out.slice();
    bad[20] ^= 0xff;
    expect(receive(bad, game)).toEqual({ kind: 'refused', why: 'tampered' });
    expect(receive(new Uint8Array(4000), game)).toEqual({ kind: 'refused', why: 'size' });
    expect(stored()).toBe(before);
  });

  it('never brings a postcard from home back home, even in a forged capsule', () => {
    const out = trip(sendScoot());
    const me = loadCourier().home!;
    const forged = decodeCapsule(out, game);
    at('B');
    receive(out, game);
    const b = loadCourier();
    const back = encodeCapsule({ ...forged, from: b.home!.id, postcards: [{ from: me.id, world: me.world, stamps: [{ kind: 'sample-cd' }] }] });
    at('A');
    expect(receive(back, game)).toEqual({ kind: 'home', postcards: 0 });
    expect(loadCourier().postcards).toEqual([]);
  });

  it('a late capsule after Call Scoot home still brings its postcards, once', () => {
    const out = trip(sendScoot());
    callHome();
    expect(loadCourier().out).toBeUndefined();
    at('B');
    receive(out, game);
    addStamp({ kind: 'sample-cd' });
    const back = trip(sendVisitorHome());
    at('A');
    expect(receive(back, game)).toEqual({ kind: 'home', postcards: 1 });
  });

  it('puts a secret game on the visitor’s postcard only as the mystery stamp', () => {
    const games = resolve(__dirname, '../../../games');
    const secrets = readdirSync(games).filter((id) => {
      const f = resolve(games, id, 'about.json');
      return existsSync(f) && (JSON.parse(readFileSync(f, 'utf8')) as { secret?: boolean }).secret === true;
    });
    expect(secrets.length).toBeGreaterThan(0);
    const out = trip(sendScoot());
    at('B');
    receive(out, game);
    for (const id of secrets) addStamp({ kind: 'game', game: id });
    const v = JSON.stringify(loadCourier().visitor);
    for (const id of secrets) expect(v).not.toContain(id);
    expect(loadCourier().visitor!.postcards[0].stamps).toEqual([{ kind: 'mystery' }]);
  });
});
