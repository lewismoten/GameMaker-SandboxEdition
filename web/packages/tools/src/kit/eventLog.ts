// An EventLog over the headless GameSim (gameSim.ts): key edges, touched cell changes, score,
// scenes, deaths and the end of the game, in tick order, so a rule can ask what a bot did.
// recordEvents() patches a sim class's press, release and tick for the length of one call and
// restores them after, so a game's own route code (tools/play.ts) runs unchanged and the engine
// is not touched. Game-agnostic: the rules that read the log live in games/kit/intentRules.ts.
import { bgBlock, mapBlock, type World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import type { GameSim } from './gameSim';

type CellChange = { kind: 'touch'; x: number; y: number; from: number; to: number };

/** What happened. `score` carries the change; `key` the scan code (without 0x80) and whether it went down. */
export type GameEvent =
  | { kind: 'key'; scan: number; down: boolean; tick: number; scene: number }
  | (CellChange & { tick: number; scene: number })
  | { kind: 'score'; delta: number; tick: number; scene: number }
  | { kind: 'scene'; to: number; from: number; tick: number; scene: number }
  | { kind: 'death'; tick: number; scene: number }
  | { kind: 'end'; tick: number; scene: number };

type Bare<E> = E extends unknown ? Omit<E, 'tick' | 'scene'> : never;

/** Scan codes people name: the arrows, Space, Enter, Esc, letters and digits. */
const KEYS: Record<string, number> = {
  Esc: 0x01,
  Enter: 0x1c,
  Space: 0x39,
  Up: 0x48,
  Down: 0x50,
  Left: 0x4b,
  Right: 0x4d,
  ...Object.fromEntries([...'QWERTYUIOP'].map((c, i) => [c, 0x10 + i])),
  ...Object.fromEntries([...'ASDFGHJKL'].map((c, i) => [c, 0x1e + i])),
  ...Object.fromEntries([...'ZXCVBNM'].map((c, i) => [c, 0x2c + i])),
  ...Object.fromEntries([...'1234567890'].map((c, i) => [c, 0x02 + i])),
};

/** The scan code for a key's name ("Enter", "Up", "Q"; any case), or undefined when it is not one we know. */
export function scanOf(name: string): number | undefined {
  const n = name.trim();
  const hit = Object.keys(KEYS).find((k) => k.toLowerCase() === n.toLowerCase());
  return hit === undefined ? undefined : KEYS[hit];
}

/** The name of a scan code, or its number in hex when it has none. */
export function nameOf(scan: number): string {
  return Object.keys(KEYS).find((k) => KEYS[k] === scan) ?? `0x${scan.toString(16)}`;
}

export class EventLog {
  readonly events: GameEvent[] = [];
  private tickNo = 0;
  constructor(private readonly sim: Pick<GameSim, 'scene' | 'ci'>) {}

  private add(e: Bare<GameEvent>, scene = this.sim.scene): void {
    this.events.push({ ...e, tick: this.tickNo, scene });
  }
  key(scan: number, down: boolean): void {
    this.add({ kind: 'key', scan, down });
  }
  /** Call around one sim.tick(): the score and scene before it, and what it returned. */
  tick(scoreBefore: number, sceneBefore: number, result: 'link' | 'dead' | 'end' | undefined, touches: CellChange[] = []): void {
    this.tickNo++;
    for (const touch of touches) this.add(touch, sceneBefore);
    const delta = this.sim.ci.score - scoreBefore;
    if (delta !== 0) this.add({ kind: 'score', delta }, sceneBefore);
    if (result === 'dead') this.add({ kind: 'death' }, sceneBefore);
    if (this.sim.scene !== sceneBefore) this.add({ kind: 'scene', from: sceneBefore, to: this.sim.scene }, sceneBefore);
    if (result === 'end') this.add({ kind: 'end' }, sceneBefore);
  }
  /** How many times `scan` went down in `scene` (any scene when undefined). */
  presses(scan: number, scene?: number): number {
    return this.events.filter((e) => e.kind === 'key' && e.down && e.scan === scan && (scene === undefined || e.scene === scene)).length;
  }
}

const METHODS = ['press', 'release', 'tick'] as const;

type SimClass = { prototype: Pick<GameSim, 'press' | 'release' | 'tick'> };

/** onTouched runs just before PLAYGAME may write the cell. Read it back before the next touch
 * (which may touch the same cell again), or at tick end, using the world the tick started in. */
function observeTouches(w: World, changes: CellChange[]): () => void {
  const previous = w.onTouched;
  let pending: CellChange | undefined;
  const confirm = () => {
    if (pending && mapBlock(w, pending.x, pending.y) === pending.to) changes.push(pending);
  };
  w.onTouched = (x, y, block) => {
    confirm();
    previous?.call(w, x, y, block);
    const from = mapBlock(w, x, y);
    const to = bgBlock(w, block).touchBl;
    pending = from !== to && block !== to ? { kind: 'touch', x, y, from, to } : undefined;
  };
  return () => {
    if (previous) w.onTouched = previous;
    else delete w.onTouched;
    confirm();
  };
}

/**
 * Runs `run` with `Sim`'s press, release and tick recording into one EventLog per sim created or
 * used meanwhile; returns the run's result and the logs in the order their sims were first used.
 * The patch is undone afterwards, also when `run` throws. One call at a time.
 */
export async function recordEvents<T>(Sim: SimClass, run: () => Promise<T>): Promise<{ result: T; logs: EventLog[] }> {
  const proto = Sim.prototype;
  const { press, release, tick } = proto;
  // A subclass inherits these; assigning would leave own properties behind, so those are deleted afterwards.
  const saved = METHODS.map((m) => [m, Object.getOwnPropertyDescriptor(proto, m)] as const);
  const logs = new Map<object, EventLog>();
  const logOf = (sim: GameSim) => {
    let l = logs.get(sim);
    if (!l) logs.set(sim, (l = new EventLog(sim)));
    return l;
  };
  proto.press = function (this: GameSim, scan: number) {
    if (!this.isHeld(scan)) logOf(this).key(scan, true);
    press.call(this, scan);
  };
  proto.release = function (this: GameSim, scan: number) {
    if (this.isHeld(scan)) logOf(this).key(scan, false);
    release.call(this, scan);
  };
  proto.tick = async function (this: GameSim) {
    const s = this.ci.score;
    const scene = this.scene;
    const touches: CellChange[] = [];
    const stop = this.w && observeTouches(this.w, touches);
    let r: Awaited<ReturnType<GameSim['tick']>>;
    try {
      r = await tick.call(this);
    } finally {
      stop?.();
    }
    logOf(this).tick(s, scene, r, touches);
    return r;
  };
  try {
    const result = await run();
    return { result, logs: [...logs.values()] };
  } finally {
    for (const [m, d] of saved) {
      if (d) Object.defineProperty(proto, m, d);
      else Reflect.deleteProperty(proto, m);
    }
  }
}
