// Plays the built title demo (disk/demo.rec) on the headless engine and checks it shows level 1's
// lesson once: the bubble is in the tunnel while Kit waits, shrinks stage by stage, then pops by itself
// (and leaves a sparkle).
//   cd web && npx vite-node ../games/short-lived/tools/demoCheck.ts
import { readFileSync } from 'node:fs';
import { parseRecording } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import { BUBBLES, TWINKLE } from '../src/monsters';
import { bubbleStagesProblem } from './bubbleStages';
import { GameSim } from './sim';

const keys = parseRecording(new Uint8Array(readFileSync(new URL('../disk/demo.rec', import.meta.url)))).slice(0, -2); // without the Esc
const sim = new GameSim(undefined, 1);
const count = (n: number | number[]) => sim.w.mm.filter((m) => (typeof n === 'number' ? [n] : n).includes(m.monnum)).length;
const ticks: number[][] = [];
for (const k of keys) {
  for (let i = 0; i < k.delta; i++) {
    await sim.tick();
    ticks.push(sim.w.mm.map((m) => m.monnum));
  }
  const scan = k.key & 0x7f;
  if (k.key & 0x80) sim.release(scan);
  else sim.press(scan);
}
console.log(`demo: ${count(BUBBLES)} bubble(s) left, ${count(TWINKLE)} sparkle(s) at the end`);
const problem = bubbleStagesProblem(ticks);
if (problem) {
  console.error(`demoCheck: expected the bubble to shrink stage by stage and then pop by itself: ${problem}`);
  process.exit(1);
}
console.log('demoCheck ok: the bubble shrank stage by stage and popped by itself');
