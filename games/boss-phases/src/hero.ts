// The kit's throwing hero with this game's star and sound.
import type { Character } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { buildThrower as kitThrower } from '../../kit/starter/throwHero';
import { STAR } from './monsters';
import { SND_THROW } from './sounds';

/** Enter, as Game-Maker names a key: scan code 28 in the high byte, ASCII 13 in the low byte. */
export const KEY_ENTER = 0x1c0d;
/** The PC scan code the bot and the demo press. */
export const SCAN_ENTER = 28;
/** Hit points and lives at the start. */
export const HERO_HIT_POINTS = 50;
export const HERO_LIVES = 3;

/** HERO.CHR: the kit's hero with Enter throwing a star. */
export function buildThrower(heroBlocks: Parameters<typeof kitThrower>[0]): Character {
  return kitThrower(heroBlocks, { monster: STAR, sound: SND_THROW });
}
