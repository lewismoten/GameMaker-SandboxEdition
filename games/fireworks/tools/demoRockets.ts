// The Fireworks title demo shows both level-one launchers and one rocket fired with Enter.
import type { World } from '@lewismoten/gamemaker-sandbox-engine/engine/world';
import type { RecordedKey } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import { SCAN_ENTER } from '../src/hero';
import { ROCKET, ROCKET_TEAL } from '../src/monsters';

export function trackDemoRockets(keys: readonly RecordedKey[]) {
  const enters = keys.filter((k) => k.key === SCAN_ENTER).length;
  const seen = { pink: false, teal: false, player: false };
  return {
    enters,
    seen,
    observe: (w: World, scene: number | undefined) => {
      if (scene !== 2) return;
      w.mm.forEach(({ monnum }, slot) => {
        if (w.mi[slot].fromchar > 0) {
          if (monnum === ROCKET) seen.player = true;
        } else if (monnum === ROCKET) seen.pink = true;
        else if (monnum === ROCKET_TEAL) seen.teal = true;
      });
    },
    problem() {
      if (enters !== 1) return `expected one Enter press, recorded ${enters}`;
      if (!seen.player) return 'no player rocket observed';
      if (!seen.pink) return 'no pink launcher rocket observed';
      if (!seen.teal) return 'no teal launcher rocket observed';
      return '';
    },
  };
}
