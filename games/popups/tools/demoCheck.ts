// Plays the built title demo (disk/demo.rec) on the headless engine and checks it shows level 1's
// lesson once: Kit touches a coin, which pays 100 and becomes a blinking 100 that rises and is gone.
//   cd web && npx vite-node ../games/popups/tools/demoCheck.ts
import { readFileSync } from 'node:fs';
import { parseRecording } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import { COIN, POP100 } from '../src/monsters';
import { GameSim } from './sim';

const recorded = parseRecording(new Uint8Array(readFileSync(new URL('../disk/demo.rec', import.meta.url))));
const keys = recorded.slice(0, -2); // without the Esc press and release
const waitBeforeEsc = recorded.at(-2)?.delta ?? 0; // the recorded wait, not one made up here
const sim = new GameSim(undefined, 1);
const count = (n: number) => sim.w.mm.filter((m) => m.monnum === n).length;
let seenNumber = false;
let payout = 0; // the score change across the tick that takes the coins from three to two
async function tick(): Promise<void> {
  const takes = count(COIN) === 3;
  const before = sim.ci.score;
  await sim.tick();
  if (takes && count(COIN) === 2) payout = sim.ci.score - before;
  seenNumber ||= count(POP100) > 0;
}
for (const k of keys) {
  for (let i = 0; i < k.delta; i++) await tick();
  const scan = k.key & 0x7f;
  if (k.key & 0x80) sim.release(scan);
  else sim.press(scan);
}
for (let i = 0; i < waitBeforeEsc; i++) await tick(); // the recorded wait before Escape
console.log(`demo: number ${seenNumber ? 'seen' : 'never seen'}, ${count(POP100)} on screen at the end, ${count(COIN)} coins left, payout ${payout}`);
if (!seenNumber || count(POP100) !== 0 || payout !== 100 || count(COIN) !== 2) {
  console.error('demoCheck: expected one coin taken, its 100 seen and gone, and the other two coins still there');
  process.exit(1);
}
console.log('demoCheck ok: the coin paid 100 and its number rose and was gone');
