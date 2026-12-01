// The real web engine (web/src/engine: runGame, playScene, the recorder) run in Node with
// no browser: a stand-in canvas, a virtual clock and animation frames that advance it as
// fast as the CPU allows. Recording and playback go through PLAYGAME's own Recorder, so
// a demo made here is the same .REC the browser (and DOS PLAYGAME) would make.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Machine } from '@lewismoten/gamemaker-sandbox-engine/engine/machine';
import { runGame } from '@lewismoten/gamemaker-sandbox-engine/engine/game';
import type { Session } from '@lewismoten/gamemaker-sandbox-engine/engine/scene';
import type { World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import { AudioEngine } from '@lewismoten/gamemaker-sandbox-engine/audio/engine';
import { GameFiles } from '../../../web/src/project/files';
import { rng } from '@lewismoten/gamemaker-sandbox-tools/kit/pixels';

const FRAME_MS = 1000 / 60;
let running = false;

/** Installs a clock and browser stand-ins for one run, preserving the host's own properties. */
async function withHeadlessClock<T>(seed: number, run: (clock: { gate?: Promise<unknown> }) => Promise<T>): Promise<T> {
  if (running) throw new Error('A headless game is already running');
  let now = 0;
  const frames = new Map<number, (t: number) => void>();
  let nextFrame = 0;
  let scheduled: NodeJS.Immediate | undefined;
  // A bot can finish thinking before the next frame advances the clock.
  const clock: { gate?: Promise<unknown> } = {};
  const pump = async () => {
    if (clock.gate) {
      const gate = clock.gate;
      clock.gate = undefined;
      await gate;
    }
    scheduled = undefined;
    now += FRAME_MS;
    const callbacks = [...frames.values()];
    frames.clear();
    for (const cb of callbacks) cb(now);
  };

  const saved = new Map<string, PropertyDescriptor | undefined>();
  const realRandom = Math.random;
  const standIns = {
    performance: { now: () => now },
    window: { addEventListener() {}, removeEventListener() {} },
    requestAnimationFrame(cb: (t: number) => void) {
      scheduled ??= setImmediate(() => void pump());
      frames.set(++nextFrame, cb);
      return nextFrame;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  };
  running = true;
  try {
    for (const [key, value] of Object.entries(standIns)) {
      saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    }
    Math.random = rng(seed);
    return await run(clock);
  } finally {
    clearImmediate(scheduled);
    frames.clear();
    Math.random = realRandom;
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    running = false;
  }
}

function fakeCanvas(): HTMLCanvasElement {
  const ctx = {
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return {
    width: 320,
    height: 200,
    getContext: () => ctx,
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 200 }),
  } as unknown as HTMLCanvasElement;
}

/** A CD game's files, read straight from cd/ (gameware, or shareware in cd/sharware). */
export function loadCdGame(kind: 'gameware' | 'shareware', id: string): GameFiles {
  const dir = join(import.meta.dirname, '../../../cd', kind === 'shareware' ? 'sharware' : 'gameware', id);
  return new GameFiles(readdirSync(dir).map((f) => [f, new Uint8Array(readFileSync(join(dir, f)))] as [string, Uint8Array]));
}

interface RunHooks {
  /**
   * Called once per game tick processed, after it ran, with the live world; return true to
   * stop, or a promise the game waits for before its next frame (keys fed meanwhile reach
   * the next tick).
   */
  onTick?: (w: World, s: Session, m: Machine) => boolean | void | Promise<unknown>;
  /** Called every rendered frame (after the screen was drawn). */
  onFrame?: (w: World, s: Session, m: Machine) => void;
  /** Every screen the machine presents (also palette fades, slides and menus, which onFrame never sees); t is the machine's ms. */
  onPresent?: (m: Machine, t: number) => void;
  /** Called with the scene number each time play enters a scene. */
  onScene?: (scene: number) => void;
  /** Called with the session as it starts (e.g. to set Session.rand). */
  onSession?: (s: Session) => void;
}

interface RunResult {
  session: Session;
  machine: Machine;
  /** The recording made (record mode). */
  rec?: Uint8Array;
}

/**
 * Plays the game from its start link with the real engine: recording the keys the hooks
 * feed (`record`), or playing back a .REC (`playback`). Monsters' randomness comes from
 * a seeded generator in place of Math.random. Stops when a hook says so, or after
 * `maxTicks` game ticks, or when play ends.
 */
export async function runHeadless(
  files: GameFiles,
  gam: string,
  o: { record?: boolean; playback?: Uint8Array; seed?: number; maxTicks?: number } & RunHooks,
): Promise<RunResult> {
  return withHeadlessClock(o.seed ?? 1, async (clock) => {
    const audio = new AudioEngine();
    audio.musicEnabled = false;
    audio.soundEnabled = false;
    const m = new Machine(fakeCanvas(), files, audio);
    try {
      if (o.onPresent) {
        const present = m.presentFrame.bind(m);
        m.presentFrame = (show?: boolean) => {
          if (show !== false) o.onPresent!(m, m.now());
          present(show);
        };
      }
      let session: Session | undefined;
      let lastClock = -1;
      let ticks = 0;
      let stop = false;
      await runGame(m, gam, {
        record: o.record,
        playback: o.playback,
        onSession: (s) => {
          session = s;
          if (o.onScene) s.onScene = o.onScene;
          o.onSession?.(s);
        },
        onFrame: (w) => {
          if (stop || !session) return;
          if (w.clock !== lastClock) {
            lastClock = w.clock;
            ticks++;
            const r = o.onTick?.(w, session, m);
            if (r instanceof Promise) clock.gate = r;
            if (r === true || ticks >= (o.maxTicks ?? Infinity)) stop = true;
          }
          o.onFrame?.(w, session, m);
          if (stop) m.destroy();
        },
      }).catch((e: Error) => {
        if (e.name !== 'Error' || e.message !== 'Game aborted') throw e;
      });
      return { session: session!, machine: m, rec: o.record ? session?.rec.save() : undefined };
    } finally {
      m.destroy();
    }
  });
}
