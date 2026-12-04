// WHO WINS?'s hero: Lami from the kit, with Enter throwing a star (kit/starter/throwHero.ts).
import type { Character } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { SCAN } from '../../kit/starter/ids';
import { buildThrower as kitThrower } from '../../kit/starter/throwHero';
import { STAR } from './monsters';
import { SND_THROW } from './sounds';

/** The PC scan code the bot and the demo press. */
export const SCAN_ENTER = SCAN.enter;
/** Hit points and lives at the start. */
export const HERO_HIT_POINTS = 50;
export const HERO_LIVES = 3;

/** HERO.CHR: the kit's hero with Enter throwing a star. */
export function buildThrower(heroBlocks: Parameters<typeof kitThrower>[0]): Character {
  return kitThrower(heroBlocks, { monster: STAR, sound: SND_THROW });
}
