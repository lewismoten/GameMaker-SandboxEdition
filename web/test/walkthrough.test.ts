// Tests: the Sandbox walkthroughs (src/walkthrough): their key encoding, the YouTube chapter
// rules, and every games/<id>/walkthrough.json being well formed with chapters YouTube takes.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { clock, decodeKeys, encodeKeys, keysAt, youtubeChapters, youtubeText, type Walkthrough } from '../src/walkthrough/format';
import { SegmentRecorder, seeded } from '../src/walkthrough/runtime';
import { SceneSim } from '../src/editor/check/sim';
import { diskFiles } from '../../games/kit/walkthrough';
import { ORIGIN } from '../../games/kit/starter/map';
import { SEQ } from '../../games/kit/starter/ids';
import { L2 } from '../../games/walk-the-ground/src/levels';
import { nextHostSegment } from '../scripts/pocketHostSegment';

const gamesDir = join(__dirname, '../../games');
const walkthroughs = readdirSync(gamesDir)
  .filter((id) => existsSync(join(gamesDir, id, 'walkthrough.json')))
  .map((id) => JSON.parse(readFileSync(join(gamesDir, id, 'walkthrough.json'), 'utf8')) as Walkthrough);

describe('walkthrough keys', () => {
  it.each([
    ['saved', true],
    ['at spawn', false],
  ] as const)('starts the Dig It scoop above the shaft (%s)', async (recording, expected) => {
    const walk = walkthroughs.find((walk) => walk.game === 'walk-the-ground')!;
    const segment = walk.segments.find((scene) => scene.scene === 3)!;
    let tick = 0;
    const events = decodeKeys(segment.keys).map(({ key, delta }) => ({ key, tick: (tick += delta) }));
    const enter = events.filter(({ key }) => (key & 0x7f) === 28);
    expect(enter.map(({ key }) => key)).toEqual([28, 156]);
    let keys = segment.keys;
    if (recording === 'at spawn') {
      // Move only Enter. Every movement stays on its recorded tick.
      enter[0].tick = 1;
      enter[1].tick = 2;
      keys = encodeKeys(keysAt(events.sort((a, b) => a.tick - b.tick)));
    }
    const player = new SegmentRecorder({ ...walk, segments: [{ ...segment, keys }] });
    player.begin();
    player.enterScene(segment.scene);

    const files = diskFiles(walk.game);
    const game = parseGame(files.get('dg.gam')!);
    const entry = game.scenes[2].links.find((link) => link.toScene === segment.scene)!;
    const sim = new SceneSim(game, segment.scene, files, entry.to);
    while (player.keysLeft) {
      for (const key of player.doPlayback()) {
        if (key < 0x80) sim.press(key);
        else sim.release(key & 0x7f);
      }
      await sim.tick();
      const { chr } = sim.w;
      if (chr.cseq === SEQ.dig) {
        expect(chr.y[0] - ORIGIN).toBe(L2.surface - 1);
        const col = chr.x[0] - ORIGIN;
        expect(
          L2.shaft.some((shaftCol) => shaftCol === col),
          `scoop started in column ${col}`,
        ).toBe(expected);
        return;
      }
    }
    throw new Error('Kit never started the scoop in the trapdoor lesson');
  });

  it('round-trip, with gaps past 16 bits', () => {
    const keys = [
      { delta: 0, key: 72 },
      { delta: 127, key: 200 },
      { delta: 128, key: 57 },
      { delta: 70000, key: 185 },
    ];
    expect(decodeKeys(encodeKeys(keys))).toEqual(keys);
  });

  it('play each segment from the tick its scene is entered', () => {
    const walk = {
      segments: [
        {
          scene: 2,
          keys: encodeKeys([
            { delta: 1, key: 77 },
            { delta: 2, key: 205 },
          ]),
        },
        { scene: 4, keys: encodeKeys([{ delta: 3, key: 57 }]) },
      ],
    } as Walkthrough;
    const r = new SegmentRecorder(walk);
    r.begin();
    r.enterScene(2);
    const ticks = (n: number) => Array.from({ length: n }, () => r.doPlayback());
    expect(ticks(3)).toEqual([[77], [], [205]]);
    // a scene with no segment of its own (passed through) keeps counting the last one
    r.enterScene(9);
    expect(ticks(2)).toEqual([[], []]);
    r.enterScene(4);
    expect(ticks(3)).toEqual([[], [], [57]]);
    expect(r.keysLeft).toBe(0);
  });

  it('keeps Pocket host keys in player order when a later scene is visited early', () => {
    const segments = [1, 2, 3].map((scene) => ({ scene, keys: encodeKeys([{ delta: 1, key: 70 + scene }]) }));
    const player = new SegmentRecorder({ segments } as Walkthrough);
    player.begin();
    let current = -1;
    for (const scene of [1, 3, 2, 3]) {
      player.enterScene(scene);
      const next = nextHostSegment(segments, current, scene);
      const hostKeys = next < 0 ? [] : decodeKeys(segments[next].keys).map(({ key }) => key);
      expect(hostKeys).toEqual(player.doPlayback());
      if (next >= 0) current = next;
    }
  });

  it('seed monsters as the simulators do (games/kit/pixels.ts rng)', () => {
    const a = seeded(1);
    const b = seeded(1);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(a()).toBeGreaterThanOrEqual(0);
  });
});

describe('YouTube chapters', () => {
  it('start at 0:00, run 10 s or more, and fold short ones into the one before', () => {
    const fps = 60;
    const ch = [
      { title: 'Opening', frame: 3 },
      { title: 'Story', frame: 5 * fps },
      { title: 'Level 1', frame: 30 * fps },
      { title: 'Level 2', frame: 36 * fps },
      { title: 'Ending', frame: 100 * fps },
    ];
    const out = youtubeChapters(ch, fps, 105 * fps);
    expect(out.map((c) => c.title)).toEqual(['Opening', 'Level 1']);
    expect(out[0].start).toBe(0);
    expect(youtubeChapters(ch, fps, 200 * fps).map((c) => c.title)).toEqual(['Opening', 'Level 1', 'Ending']);
  });

  it('write times as YouTube does', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(83.9)).toBe('1:23');
    expect(clock(3725)).toBe('1:02:05');
  });

  it('make a title and a description with the chapter list', () => {
    const t = youtubeText({
      gameTitle: 'Test Game',
      year: 1995,
      company: 'Sandbox Software',
      url: 'https://example.com/#/game/cd:test',
      fps: 60,
      frames: 60 * 120,
      chapters: [
        { title: 'Opening', frame: 0 },
        { title: 'Level 1', frame: 600 },
        { title: 'Ending', frame: 6000 },
      ],
    });
    expect(t.title).toBe('Test Game (1995 DOS, Sandbox Software) — Full Walkthrough, No Commentary');
    expect(t.description).toContain('0:00 Opening\n0:10 Level 1\n1:40 Ending');
    expect(t.description).toContain('Claude Opus 5.5');
    expect(t.description).toContain('https://example.com/#/game/cd:test');
  });
});

describe.each(walkthroughs.map((w) => [w.game, w] as const))('%s walkthrough', (_id, w) => {
  it('is complete and timed', () => {
    expect(w.version).toBe(1);
    expect(w.segments.length).toBeGreaterThan(0);
    for (const s of w.segments) expect(() => decodeKeys(s.keys)).not.toThrow();
    expect(w.timeline.frames).toBeGreaterThan(0);
    expect(w.timeline.chapters[0].frame).toBe(0);
    expect(w.timeline.chapters.map((c) => c.title)).toContain('Ending');
  });

  it('has a chapter list YouTube takes', () => {
    const yt = youtubeChapters(w.timeline.chapters, w.timeline.fps, w.timeline.frames);
    expect(yt.length).toBeGreaterThanOrEqual(3);
    expect(yt[0].start).toBe(0);
    const ends = [...yt.slice(1).map((c) => c.start), w.timeline.frames / w.timeline.fps];
    yt.forEach((c, i) => expect(ends[i] - c.start).toBeGreaterThanOrEqual(10));
  });
});
