// Plays the built title demo (disk/demo.rec) on the real engine and checks it shows each lesson once:
// the four levels entered in order, and no game over. The recording's keys play as one unbroken list, as the demo
// recorder counts game ticks across scene changes.
//   cd web && npx vite-node ../games/around-the-room/tools/demoCheck.ts
import { readFileSync } from 'node:fs';
import { parseRecording } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import { encodeKeys } from '../../../web/src/walkthrough/format';
import { replay } from '../../kit/walkthrough';

const recorded = parseRecording(new Uint8Array(readFileSync(new URL('../disk/demo.rec', import.meta.url))));
const ending = recorded.slice(-2).map((k) => k.key);
if (ending.join(' ') !== '1 129') {
  console.error(`demoCheck: expected the recording to end with Esc pressed and released (1 129); got ${ending.join(' ')}`);
  process.exit(1);
}
const keys = recorded.slice(0, -2); // without the Esc
const r = await replay(
  'around-the-room',
  {
    version: 1,
    game: 'around-the-room',
    rand: { seed: 1, per: 'scene' },
    segments: [{ scene: 2, keys: encodeKeys(keys) }],
    chapters: [],
    timeline: { fps: 30, frames: 0, chapters: [] },
  },
  { maxMinutes: 4 },
);
const seen = r.scenes.join(' ');
if (r.error) console.log(r.error);
console.log(`demo: scenes entered ${r.scenes.join(' ')}; ${r.keysLeft} keys unplayed`);
if (r.error || seen !== '2 3 4 5' || r.keysLeft) {
  console.error(`demoCheck: expected scenes 2 3 4 5 with every key played and no ending; got ${seen}`);
  process.exit(1);
}
console.log('demoCheck ok: walked the floor, the left wall, the ceiling and the right wall, no game over');
