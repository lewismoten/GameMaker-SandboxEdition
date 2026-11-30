// Plays three jumps on the built disk (a standing tap of Space, a running jump, and a running jump that turns around in the air) and
// prints, per tick, the hero's sequence, frame, lower block, height and column. With an output folder it also writes jump-strip.png:
// one picture per tick, the three jumps one above the other, on grass. No picture of Mara in it may ever carry a shadow.
//   cd web && npx vite-node ../games/shadows/tools/jumpProbe.ts [outDir]
import { join } from 'node:path';
import { BLEN, CHARBL, TRANSPARENT, orientIndex } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { Pixels } from '@lewismoten/gamemaker-sandbox-tools/kit/pixels';
import { writePng } from '@lewismoten/gamemaker-sandbox-tools/kit/png';
import { SCAN } from '../../kit/starter/ids';
import { groundColors } from '../src/blocks';
import { buildLevels } from '../src/levels';
import { GameSim } from './sim';

const { pal } = buildLevels();
const out = process.argv[2];
const TICKS = 32;
const ROW = 112;
const strip = new Pixels(TICKS * 22, 3 * ROW, groundColors(pal, 'grass').base);

type Script = (t: number, sim: GameSim) => void;
async function probe(label: string, script: Script, row: number): Promise<void> {
  const sim = new GameSim(undefined, 1);
  for (let i = 0; i < 20; i++) await sim.tick();
  console.log(`--- ${label}`);
  const rows: string[] = [];
  for (let t = 0; t < TICKS; t++) {
    script(t, sim);
    await sim.tick();
    const c = sim.w.chr;
    const fr = c.sequences[c.cseq].frames[c.cframe];
    strip.rect(t * 22, row * ROW + 104, 22, 8, groundColors(pal, 'grass').dark);
    const lift = 19 * 20 - (c.y[0] * 20 + c.y[1]);
    if (fr) {
      // Use the scene's loaded CBL, including the orientation of each half of the pose.
      for (const [half, index] of [fr.pic1, fr.pic2].entries()) {
        if (index >= CHARBL) continue;
        const picture = new Pixels(BLEN, BLEN).map((x, y) => sim.w.cblk[index].pixels[orientIndex(half ? fr.orient >> 4 : fr.orient & 15, x, y)]);
        strip.blit(picture, t * 22 + 1, row * ROW + 64 - lift + half * BLEN, TRANSPARENT);
      }
    }
    rows.push(`${t} seq${c.cseq} f${c.cframe} ${fr?.pic2} y=${c.y[0]}.${c.y[1]} x=${c.x[0]}.${c.x[1]}`);
  }
  console.log(rows.join('\n'));
}
await probe('standing tap', (t, s) => (t === 2 ? s.press(SCAN.space) : t === 3 ? s.release(SCAN.space) : undefined), 0);
await probe(
  'running jump (Space held 3 ticks)',
  (t, s) => {
    if (t === 2) (s.press(SCAN.right), s.press(SCAN.space));
    if (t === 5) s.release(SCAN.space);
  },
  1,
);
await probe(
  'running right, then turning left in the air',
  (t, s) => {
    if (t === 2) (s.press(SCAN.right), s.press(SCAN.space));
    if (t === 4) s.release(SCAN.space);
    if (t === 14) (s.release(SCAN.right), s.press(SCAN.left));
  },
  2,
);
if (out) writePng(join(out, 'jump-strip.png'), strip, pal.pal, 3);
