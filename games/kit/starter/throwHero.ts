// A Starter hero who throws: the kit's hero with the Throw sequence tied to Enter. The kit draws
// the three poses (wind up, release, follow through) and keeps them in the file with no key;
// this gives the sequence a key and puts a frame in the middle that gives birth to the thrown
// monster (a frame whose second picture is MONBL births monster number "first picture", the way
// every Game-Maker hero shoots; see code/GM/PLAYGAME.C CharBirthMon). THROW IT, THE GIANT and
// WHO WINS? use it.
import { MONBL } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { emptyFrame, type Character } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { KEY, SEQ } from './ids';
import { buildHero } from './heroChar';

/** What the throw births and plays. */
export interface ThrowOptions {
  /** Monster number born mid-throw. */
  monster: number;
  /** Sound effect played with the throw. */
  sound: number;
}

/** HERO.CHR: the kit's hero with Enter throwing `monster`. */
export function buildThrower(heroBlocks: Parameters<typeof buildHero>[0], { monster, sound }: ThrowOptions): Character {
  const ch = buildHero(heroBlocks, { heldRise: { push: 12 } });
  const s = ch.sequences[SEQ.throw];
  const [windUp, release, follow] = s.frames;
  const birth = { ...emptyFrame(), x: 0, y: 20, pic1: monster, pic2: MONBL, pause: 0 };
  const frames = [windUp, release, birth, follow];
  frames.forEach((f, i) => (s.frames[i] = f));
  for (let i = frames.length; i < s.frames.length; i++) s.frames[i] = emptyFrame(true);
  // Enter throws once a press (norepeat); the toss cannot be cut short (ground: 1), so a
  // monster is never born without the arm swinging
  Object.assign(s, { key: KEY.enter, sound, norepeat: 1, ground: 1, jstkMov: 9, jstkBut: 2 });
  return ch;
}
