// Plays a walkthrough (format.ts) on the real engine, deterministically: the Machine runs on
// a clock of its own that moves 1/60 s a frame, nobody's keys or mouse reach the game, and
// the monsters' random numbers are seeded as the bot's simulator seeded them. The same run
// is watched in the browser, rendered into an MP4 faster than real time, and checked in Node
// (games/kit/walkthrough.ts), and comes out the same each time.
//
// The front end follows PLAYGAME's runGame (engine/game.ts): the title and its song, the
// menu, where the walkthrough reads the storyline and then picks Play, every level through
// play() as a demo plays them, the ending and score table, and back on the menu the credits.
import { mulberry32 } from '../seededRandom';
import { fromCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { Machine } from '@lewismoten/gamemaker-sandbox-engine/engine/machine';
import { Recorder } from '@lewismoten/gamemaker-sandbox-engine/engine/recorder';
import { gameNameOf, loadGameFile, play } from '@lewismoten/gamemaker-sandbox-engine/engine/game';
import { sceneFile, type Session } from '@lewismoten/gamemaker-sandbox-engine/engine/scene';
import { drawDefaultScreen, drawMenu, gVertMenu, highScoreFile, menuMarker, readHighScores } from '@lewismoten/gamemaker-sandbox-engine/engine/menus';
import { playerLook, type PlayerLook } from '@lewismoten/gamemaker-sandbox-engine/engine/playerLook';
import type { PlayerPatches } from '@lewismoten/gamemaker-sandbox-engine/player/patchRules';
import { serializeHighScores } from '@lewismoten/gamemaker-sandbox-engine/formats/highscore';
import { fillBlankScores } from './madeUpScores';
import type { ItemKind, WalkItem } from './items';
import { showGraphic } from '@lewismoten/gamemaker-sandbox-engine/engine/showGraphic';
import { newCharInfo } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import { AudioEngine } from '@lewismoten/gamemaker-sandbox-engine/audio/engine';
import { TICK_RATE } from '@lewismoten/gamemaker-sandbox-engine/audio/cmfPlayer';
import { PALETTE_SIZE } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import type { RecordedKey } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import type { GameFiles } from '../project/files';
import { DEFAULT_HOLD, decodeKeys, WALKTHROUGH_FPS, type Walkthrough } from './format';

/** The walkthroughs' generator (Mulberry32), by the name the games' tools use for it. */
export { mulberry32 as seeded } from '../seededRandom';

export type { AudioEvent } from '@lewismoten/gamemaker-sandbox-tools/kit/audioEvents';
import type { AudioEvent } from '@lewismoten/gamemaker-sandbox-tools/kit/audioEvents';

/**
 * The game's sound, also written down with the walkthrough clock's time (for the video's
 * soundtrack, audioRender.ts). It plays out loud only once resume() has been called.
 */
export class WalkAudio extends AudioEngine {
  readonly events: AudioEvent[] = [];
  /** Keep the events (a video being made); a player that only listens leaves this off. */
  logging = false;
  now: () => number = () => 0;
  private song?: Uint8Array;
  private muted = false;
  /** False: a PC without a Sound Blaster (PLAYGAME's SoundCard() found none): no songs, every effect on the speaker. */
  card = true;

  private log(e: AudioEvent): void {
    if (this.logging) this.events.push(e);
  }

  override async playSong(bytes: Uint8Array | undefined): Promise<boolean> {
    if (!this.card) {
      // no song without the card, but kept in mind for when it goes back in
      this.stopSong();
      this.song = bytes;
      return false;
    }
    // super stops the song playing first (and that is written down first)
    const done = super.playSong(bytes);
    this.log({ t: this.now(), kind: 'song', bytes });
    this.song = bytes;
    return done;
  }

  override stopSong(): void {
    this.log({ t: this.now(), kind: 'stopSong' });
    this.song = undefined;
    super.stopSong();
  }

  override pauseMusic(paused: boolean): void {
    this.log({ t: this.now(), kind: 'pause', paused });
    super.pauseMusic(paused || this.muted);
  }

  override playSpeaker(freqs: ArrayLike<number>): void {
    if (!this.soundEnabled) return;
    this.log({ t: this.now(), kind: 'speaker', freqs });
    if (!this.muted) this.beep(freqs);
  }

  override stopSpeaker(): void {
    this.log({ t: this.now(), kind: 'stopSpeaker' });
    this.beeping = undefined;
    super.stopSpeaker();
  }

  /** Held by the player's Pause (setMuted(false) leaves the music waiting then). */
  private held = false;

  /** The speaker effect sounding (from when, on the audio clock), or held by setPaused (the ticks still to play). */
  private beeping?: { freqs: ArrayLike<number>; started: number; held?: ArrayLike<number> };

  private beep(freqs: ArrayLike<number>): void {
    super.playSpeaker(freqs);
    this.beeping = { freqs, started: this.context?.currentTime ?? 0 };
  }

  /**
   * The player's Pause: the music, a voice and a speaker effect all hold where they are, and
   * go on from there on Play.
   */
  setPaused(paused: boolean): void {
    this.held = paused;
    this.pauseMusic(paused);
    this.pauseVoc(paused);
    const b = this.beeping;
    if (!b) return;
    if (paused && !b.held) {
      const done = Math.floor(((this.context?.currentTime ?? b.started) - b.started) * TICK_RATE);
      super.stopSpeaker();
      this.beeping = done < b.freqs.length ? { ...b, held: Array.prototype.slice.call(b.freqs, Math.max(0, done)) as number[] } : undefined;
    } else if (!paused && b.held) {
      if (this.muted) this.beeping = undefined;
      else this.beep(b.held);
    }
  }

  override playVoc(bytes: Uint8Array | undefined): boolean {
    if (!this.soundEnabled || !this.card) return false;
    this.log({ t: this.now(), kind: 'voc', bytes });
    return this.muted ? false : super.playVoc(bytes);
  }

  override stopVoc(): void {
    this.log({ t: this.now(), kind: 'stopVoc' });
    super.stopVoc();
  }

  /** Starts the sound (from a click): the song playing now starts over, as it can't be joined midway. */
  async start(): Promise<void> {
    const fresh = !this.context;
    await this.resume();
    if (fresh && this.song && !this.muted && this.card) await super.playSong(this.song);
  }

  /** Takes the Sound Blaster out or puts it back while the game plays (`session` is the game's, for its speakerOnly). */
  setCard(on: boolean, session?: Session): void {
    if (session) session.speakerOnly = !on;
    if (on === this.card) return;
    this.card = on;
    const song = this.song;
    if (!on) {
      this.stopSong();
      this.stopVoc();
      this.song = song;
    } else if (song && !this.muted) void this.playSong(song);
  }

  /** Silences the music and effects (the music waits where it is). */
  setMuted(muted: boolean): void {
    this.muted = muted;
    super.pauseMusic(muted || this.held);
    if (muted) {
      this.beeping = undefined;
      super.stopSpeaker();
      super.stopVoc();
    }
  }
}

/** The PC the walkthrough plays on: its own clock, no live input, "hit any key" screens held `hold` seconds. */
class WalkMachine extends Machine {
  time = 0;
  /** Called when the game asks for the next frame (it is idle until then). */
  asked?: () => void;
  private keys: { at: number; scan: number }[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    files: GameFiles,
    audio: AudioEngine,
    readonly hold: number,
  ) {
    super(canvas, files, audio, { frames: 'manual', input: false });
  }

  override now(): number {
    return this.time;
  }

  override frame(): Promise<void> {
    const p = super.frame();
    this.asked?.();
    return p;
  }

  override pauseTimeKey(seconds = Infinity) {
    return super.pauseTimeKey(Math.min(seconds, this.hold));
  }

  /** Presses (and lets go of) a key `ms` from now, as someone at the menu would. */
  pressIn(ms: number, scan: number): void {
    this.keys.push({ at: this.time + ms, scan });
  }

  /** Sends the keys whose time has come. */
  typeDue(): void {
    while (this.keys.length && this.keys[0].at <= this.time) {
      const { scan } = this.keys.shift()!;
      this.keyboard.inject(scan, true);
      this.keyboard.inject(scan, false);
    }
  }
}

/** Plays each segment's keys from the tick its scene is entered (format.ts). */
export class SegmentRecorder extends Recorder {
  private segments: { scene: number; keys: RecordedKey[] }[];
  private nextSegment = 0;
  private segKeys: RecordedKey[] = [];
  private segIndex = 0;
  private segTicks = 0;
  private segLast = 0;

  constructor(walk: Walkthrough) {
    super();
    this.segments = walk.segments.map((s) => ({ scene: s.scene, keys: decodeKeys(s.keys) }));
  }

  /** Play starts: a demo playing (no high score is asked for). */
  begin(): void {
    this.initPlayback(new Uint8Array(0));
  }

  enterScene(scene: number): void {
    const seg = this.segments[this.nextSegment];
    if (!seg || seg.scene !== scene) return;
    this.nextSegment++;
    this.segKeys = seg.keys;
    this.segIndex = 0;
    this.segTicks = 0;
    this.segLast = 0;
  }

  /** Keys still to come in all (0 once the walkthrough has played every key). */
  get keysLeft(): number {
    return this.segKeys.length - this.segIndex + this.segments.slice(this.nextSegment).reduce((n, s) => n + s.keys.length, 0);
  }

  override doPlayback(): number[] {
    const out = super.doPlayback();
    if (this.halted || !this.playing) return out;
    return out.concat(this.segmentTick());
  }

  /** A key screen waiting for keys (the drop picker) polls once a tick, as a recording made in the tick-counted sim expects. */
  override pollOnce(): number[] {
    if (this.halted || !this.playing) return [];
    return this.segmentTick();
  }

  /** One tick of the segment's keys: those that have become due. */
  private segmentTick(): number[] {
    const out: number[] = [];
    this.segTicks++;
    while (this.segIndex < this.segKeys.length && this.segLast + this.segKeys[this.segIndex].delta <= this.segTicks) {
      out.push(this.segKeys[this.segIndex].key);
      this.segLast += this.segKeys[this.segIndex].delta;
      this.segIndex++;
    }
    return out;
  }
}

interface WalkHooks {
  /** A chapter starts (index into the chapters as they come: the opening, the story, the game's, the ending, the credits). */
  onChapter?: (title: string) => void;
  onSession?: (s: Session) => void;
  /** Something new is on screen: a level, the menu, the scores or the credits (the engine's own pictures come by Machine.onItem). */
  onItem?: (kind: ItemKind, name: string, num?: number) => void;
}

const SCAN_UP = 72;
const SCAN_DOWN = 80;
const SCAN_ENTER = 28;

/** The chapters the front end adds around the game's own. */
const FRONT_CHAPTERS = { opening: 'Opening', story: 'Story', ending: 'Ending', credits: 'Credits' };

/** The walkthrough itself: PLAYGAME's front end (runGame) with a viewer who knows what to pick. */
async function runWalkthrough(m: WalkMachine, gamFile: string, walk: Walkthrough, hooks: WalkHooks, look: PlayerLook): Promise<void> {
  const game = loadGameFile(m, gamFile);
  const rec = new SegmentRecorder(walk);
  m.keyPollOnce = () => rec.pollOnce(); // the drop picker's keys come from the segment
  const shared = mulberry32(walk.rand.seed);
  const marks = new Map(walk.chapters.map((c) => [c.scene, c.title]));
  const chapter = (title: string) => hooks.onChapter?.(title);
  let levelAt = -1;
  const levelNo = new Map<number, number>();
  m.onItem = (kind, name) => hooks.onItem?.(kind, name);
  const s: Session = {
    m,
    game,
    gameName: gameNameOf(gamFile),
    ci: newCharInfo(),
    colors: new Uint8Array(PALETTE_SIZE),
    rec,
    sndClock: 1,
    timerCounter: 1,
    soundOn: true,
    musicOn: m.audio.musicEnabled,
    speakerOnly: m.audio instanceof WalkAudio && !m.audio.card,
    speed: {},
    look,
    rand: () => (walk.rand.per === 'scene' ? mulberry32(walk.rand.seed) : shared),
    onScene: (scene) => {
      rec.enterScene(scene);
      if (scene === 1) {
        // the ending: a fresh disk's empty Top Ten gets made-up callers' scores (madeUpScores.ts)
        const name = highScoreFile(s.gameName);
        m.files.set(name, serializeHighScores(fillBlankScores(readHighScores(m, s.gameName), s.ci.score, walk.rand.seed)));
        hooks.onItem?.('scores', '');
        return chapter(FRONT_CHAPTERS.ending);
      }
      if (scene > 1 && scene !== levelAt) {
        levelAt = scene;
        if (!levelNo.has(scene)) levelNo.set(scene, levelNo.size + 1);
        hooks.onItem?.('level', marks.get(scene) || fromCp437(game.scenes[scene]?.desc ?? ''), levelNo.get(scene));
      }
      const title = marks.get(scene);
      if (title !== undefined) {
        marks.delete(scene);
        chapter(title || fromCp437(game.scenes[scene]?.desc ?? '') || `Scene ${scene}`);
      }
    },
  };
  hooks.onSession?.(s);
  await m.need(highScoreFile(s.gameName)); // loaded now, so the ending can fill it in (onScene)
  const file = (scene: number, slot: number) => sceneFile(game, scene, slot);
  const show = (f: string, cols?: Uint8Array, pause?: number) => showGraphic(m, f, { cols, pause, gamePalette: s.colors, look });
  /** A story or credits page with something to show: the file is on the disk, and a text file has more than blanks. */
  const hasPage = async (f: string | undefined) => {
    if (!f) return false;
    await m.need(f);
    const bytes = m.files.get(f);
    if (!bytes?.length) return false;
    // blanks, line ends and the DOS end-of-file mark (26) don't count
    return !/\.txt$/i.test(f) || bytes.some((b) => b > 32 && b !== 26);
  };
  const song = async (slot: number) => {
    await m.need(file(0, slot));
    await m.audio.playSong(m.files.get(file(0, slot) ?? ''));
  };

  // The title (with the Sandbox logo and the opening cartoons)
  chapter(FRONT_CHAPTERS.opening);
  m.want(file(0, 0), file(0, 2), file(0, 3));
  await song(1);
  if (file(0, 0)) await show(file(0, 0)!);

  // The menu, as runGame draws it
  let choice = 1;
  let blue = 0;
  const marker = menuMarker(look);
  const menu = async () => {
    hooks.onItem?.('menu', '');
    if (file(0, 2)) await show(file(0, 2)!, s.colors, 0);
    else drawDefaultScreen(m, s.colors);
    blue = drawMenu(m.screen, look, s.colors, game.scenes[0].desc);
    return m.screen.snapshot();
  };
  /** Moves the menu's marker to `to` a key at a time and picks it. */
  const pick = async (to: number) => {
    let at = 1200;
    for (let c = choice; c !== to; c += to > choice ? 1 : -1, at += 450) m.pressIn(at, to > choice ? SCAN_DOWN : SCAN_UP);
    m.pressIn(at + 500, SCAN_ENTER);
    choice = await gVertMenu(m, marker.x, marker.y, marker.dy, 6, blue, Infinity, choice, true, marker.width);
  };

  await song(3);
  let screen = await menu();
  if (walk.story !== false && (await hasPage(file(0, 4)))) {
    await pick(3);
    chapter(FRONT_CHAPTERS.story);
    m.screen.restore(screen);
    await song(5);
    await show(file(0, 4)!);
    await song(3);
    await menu();
  }
  await pick(1);
  m.audio.stopSong();
  rec.begin();
  await play(s, 0);

  // Back on the menu: the credits (skipped when there are none to read)
  if (await hasPage(file(0, 7))) {
    await song(3);
    choice = 1;
    screen = await menu();
    await pick(4);
    chapter(FRONT_CHAPTERS.credits);
    hooks.onItem?.('credits', '');
    m.screen.restore(screen);
    await show(file(0, 7)!);
  }
  m.audio.stopSong();
  await m.fadeAllTo(0, 0, 0);
}

/**
 * Steps a walkthrough frame by frame. Each step moves the clock one frame (1/60 s, or more
 * for a fast skip ahead) and lets the game run until it waits for the next frame.
 */
export class WalkRun {
  readonly m: WalkMachine;
  readonly audio: WalkAudio;
  frame = 0;
  done = false;
  error?: unknown;
  session?: Session;
  /** Chapters reached so far, with the frame each began on. */
  readonly chapters: { title: string; frame: number; time: number }[] = [];
  /** Items shown so far (items.ts), with the run's clock when each began. */
  readonly items: WalkItem[] = [];
  onChapter?: (title: string, index: number) => void;
  private ended: Promise<void>;
  private started?: Promise<void>;

  constructor(
    canvas: HTMLCanvasElement,
    files: GameFiles,
    readonly gam: string,
    readonly walk: Walkthrough,
    audio = new WalkAudio(),
    /** The project's DOS player patches (dosPlayer/): the menu's words and the player's screens as its .EXE shows them. */
    player?: PlayerPatches,
  ) {
    this.audio = audio;
    this.m = new WalkMachine(canvas, files, audio, walk.hold ?? DEFAULT_HOLD);
    audio.now = () => this.m.time;
    let resolve!: () => void;
    this.ended = new Promise((r) => (resolve = r));
    void this.ended.then(() => (this.done = true));
    this.run = () =>
      runWalkthrough(
        this.m,
        gam,
        walk,
        {
          onSession: (s) => (this.session = s),
          onItem: (kind, name, num) => {
            const last = this.items[this.items.length - 1];
            if (last && last.kind === kind && last.name === name && last.time === this.m.time) return;
            this.items.push({ kind, name, num, time: this.m.time });
          },
          onChapter: (title) => {
            this.chapters.push({ title, frame: this.frame, time: this.m.time });
            this.onChapter?.(title, this.chapters.length - 1);
          },
        },
        playerLook(player),
      )
        .catch((e) => {
          if (!this.m.aborted) this.error = e;
        })
        .finally(resolve);
  }

  private run: () => Promise<void>;

  /** Waits until the game asks for a frame (or ends). */
  private idle(start: () => void): Promise<void> {
    const asked = new Promise<void>((r) => (this.m.asked = r));
    start();
    return Promise.race([asked, this.ended]);
  }

  /** Starts the game; resolves once it waits for its first frame. */
  start(): Promise<void> {
    this.started ??= this.idle(() => void this.run());
    return this.started;
  }

  /** One frame: `ms` of game time (1000/60 by default); `show` paints the screen's canvas. */
  async step(show = true, ms = 1000 / WALKTHROUGH_FPS): Promise<boolean> {
    await this.start();
    if (this.done) return false;
    this.frame++;
    this.m.time += ms;
    this.m.typeDue();
    await this.idle(() => this.m.presentFrame(show));
    return !this.done;
  }

  /** The time the game has played, in ms. */
  get time(): number {
    return this.m.time;
  }

  stop(): void {
    this.m.destroy();
  }
}

/** One frame of the screen as RGBA (for the video). */
export function screenRgba(m: Machine, out = new Uint8ClampedArray(320 * 200 * 4)): Uint8ClampedArray {
  const px = m.screen.pixels;
  const pal = m.screen.palette;
  const lut = new Uint8Array(768);
  // the VGA's 6-bit levels to 8 bits, as the screen shows them
  for (let i = 0; i < 768; i++) lut[i] = (pal[i] << 2) | (pal[i] >> 4);
  for (let i = 0, o = 0; i < px.length; i++, o += 4) {
    const c = px[i] * 3;
    out[o] = lut[c];
    out[o + 1] = lut[c + 1];
    out[o + 2] = lut[c + 2];
    out[o + 3] = 255;
  }
  return out;
}

/** A stand-in canvas for running without a page (Node checks): the screen only needs a 2D context to put pixels in. */
export function headlessCanvas(): HTMLCanvasElement {
  const ctx = {
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => undefined,
  };
  return {
    width: 320,
    height: 200,
    getContext: () => ctx,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 200 }),
  } as unknown as HTMLCanvasElement;
}
