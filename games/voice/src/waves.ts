// OUT LOUD's sound waves: a monster that stands at level 3's speaker for as long as its goodbye
// clip plays, then is gone, so a player with the sound off sees when the line has finished.
// The `sounding` block (speakerBlocks.ts) gives birth to it. It can't hurt or be hurt (power 150,
// no hit points, not solid), never moves, and lives the clip's length in game ticks, worked out
// from the clip itself (VOICES.bye), so a retaken clip keeps its waves in step.
import { decodeVoc } from '@lewismoten/gamemaker-sandbox-engine/formats/voc';
import { LASTMON, type Monster } from '@lewismoten/gamemaker-sandbox-engine/formats/monster';
import type { Block } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { corner, mon } from '@lewismoten/gamemaker-sandbox-tools/kit/actors';
import { outline } from '@lewismoten/gamemaker-sandbox-tools/kit/blit';
import { Pixels } from '@lewismoten/gamemaker-sandbox-tools/kit/pixels';
import type { Book } from '../../kit/starter/book';
import type { Pal } from '../../kit/starter/palette';
import { drawWaves } from './speakerBlocks';
import { VOICES } from './voices';

/** The waves' number in vo.mon (the Starter monsters use 0 to 2). */
export const WAVES = 10;
/** The game clock: 18.2 ticks a second (PLAYGAME's TimerCounter). */
const TICKS_PER_SECOND = 1193180 / 65536;

/** How many game ticks the goodbye clip plays. */
export function goodbyeTicks(): number {
  const voc = decodeVoc(VOICES.bye);
  return Math.ceil((voc.samples.length / voc.sampleRate) * TICKS_PER_SECOND);
}

/** The speaker's own waves (speakerBlocks.ts), `out` pixels further out, on a see-through block. */
function waves(pal: Pal, out: number): Pixels {
  const p = new Pixels(20, 20, 255);
  drawWaves(p, pal, out);
  return outline(p, pal.c('ink', 0), { transparent: 255 });
}

/** Adds the waves' two pictures to the monster blocks (after buildMonsterBlocks). */
export function addWaveBlocks(mb: Book, pal: Pal): void {
  mb.add('waves0', waves(pal, 0));
  mb.add('waves1', waves(pal, 1));
}

/** The waves monster, put in `set` at WAVES. */
export function addWavesMonster(set: Monster[], mb: Book): void {
  set[WAVES] = mon(
    [
      [mb.n('waves0'), 3],
      [mb.n('waves1'), 3],
    ],
    // born the tick after the touch that started the clip, so it lives one tick less
    { power: 150, thru: 0, end: goodbyeTicks() - 1, newmon: LASTMON },
    [corner(0, 0, 1)],
  );
}

/** `sounding` gives birth to the waves on every game tick it is there (it lasts one tick). */
export function finishWaveBlocks(blocks: Block[], book: Book): void {
  const b = blocks[book.n('sounding')];
  b.birthMon = WAVES;
  b.birthTime = 1;
}
