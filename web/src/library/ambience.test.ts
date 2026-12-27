// The Library room's visitors and sounds (ambience.ts) leave no window listener behind once the room is
// gone: a hashchange listener left on window kept each visit's whole room alive (perf:memory, 2026-12-27).
// (There is no DOM here: a bare window and room stand in.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@lewismoten/gamemaker-sandbox-engine/audio/output', () => ({ output: () => undefined }));
vi.mock('../media/demoAudio', () => ({ demoAudio: () => 'none' }));
vi.mock('./roomObjects', () => ({ place: () => undefined }));

const { startAmbience } = await import('./ambience');

/** Every listener added to the stand-in window, with the signal that ends it. */
let added: { type: string; signal?: AbortSignal }[] = [];
const win = new EventTarget();

beforeEach(() => {
  vi.useFakeTimers();
  added = [];
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, querySelector: () => null });
  vi.stubGlobal('addEventListener', (type: string, f: EventListener, o?: AddEventListenerOptions) => {
    added.push({ type, signal: o?.signal });
    win.addEventListener(type, f, o);
  });
  vi.stubGlobal('removeEventListener', (type: string, f: EventListener, o?: EventListenerOptions | boolean) => win.removeEventListener(type, f, o));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('startAmbience', () => {
  it('ends every window listener it added once the room has left the page', () => {
    const room = { isConnected: true, querySelector: () => null } as unknown as HTMLElement;
    startAmbience(room);
    expect(added.map((a) => a.type).sort()).toEqual(['hashchange', 'keydown', 'pointerdown']);
    expect(added.every((a) => a.signal && !a.signal.aborted)).toBe(true);

    // still on the page: an address change inside the Library keeps them
    win.dispatchEvent(new Event('hashchange'));
    vi.advanceTimersByTime(2500);
    expect(added.some((a) => a.signal?.aborted)).toBe(false);

    // leaving: the room is gone and the next look finds it so
    (room as unknown as { isConnected: boolean }).isConnected = false;
    win.dispatchEvent(new Event('hashchange'));
    vi.advanceTimersByTime(2500);
    expect(added.every((a) => a.signal?.aborted)).toBe(true);
  });
});
