// Compare the Pocket Player's compiled level renderer with the engine on First Steps.
// Write the engine, firmware and simulated unswapped colors side by side.
//   cd web && npx vite-node scripts/pocketColorCheck.ts <out.png>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { crc32 } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { parseMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { parseBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { vga8 } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import { renderRegion } from '@lewismoten/gamemaker-sandbox-tools/kit/levelPicture';
import { pocketRepoDir, requirePocketRepo } from './pocketRepo';

requirePocketRepo('pocketColorCheck');
const d = '../games/first-steps/disk/'; // the unpacked files the Pocket Player packs (pocketData.ts)
const map = parseMap(new Uint8Array(readFileSync(d + 'walk.map')));
const blocks = readFileSync(d + 'steps.bbl');
const bbl = parseBlocks(blocks, 150);
const pal = new Uint8Array(readFileSync(d + 'steps.pal'));
const OX = 11,
  OY = 12,
  TILE = 30;

// The board's color and drawing functions are file-local in its Arduino translation unit.
const src = join(pocketRepoDir, 'src');
const board = readFileSync(join(src, 'main.cpp'), 'utf8');
function definition(name: string): string {
  const body = board.match(new RegExp(`^static \\w+ ${name}\\([^;{}]*\\)\\s*\\{.*?^}`, 'ms'));
  if (!body) throw new Error(`Cannot find the firmware definition of ${name} in src/main.cpp`);
  return body[0];
}

const scratch = mkdtempSync(join(tmpdir(), 'pocket-color-'));
let firmware: Buffer;
try {
  writeFileSync(join(scratch, 'pocketColorFirmware.inc'), ['panel565', 'setPalette6', 'drawRegion'].map(definition).join('\n'));
  const exe = join(scratch, 'pocket-color');
  const host = fileURLToPath(new URL('./pocketColorHost.cpp', import.meta.url));
  execFileSync('c++', ['-std=c++17', '-O1', '-I', src, '-I', scratch, host, '-o', exe], { stdio: 'inherit' });
  firmware = execFileSync(exe, { input: Buffer.concat([Uint8Array.of(OX, OY), map.blocks, pal, blocks]), stdio: ['pipe', 'pipe', 'inherit'] });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

// The panel reads the first byte on the wire as the high byte of RGB565.
const panel = (w: number): number[] => {
  const r = (w >> 11) & 31,
    g = (w >> 5) & 63,
    b = w & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
};

const W = 16 * TILE,
  H = 10 * TILE;
if (firmware.length !== W * H * 2) throw new Error(`Unexpected Pocket frame size: ${firmware.length} bytes`);
const exp = renderRegion(map, bbl, [], [], OX, OY, 16, 10); // 320x200 palette indices
const shots: Uint8Array[] = [0, 1, 2].map(() => new Uint8Array(W * H * 3));
let worst = 0;
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const idx = exp.px[Math.floor((y * 2) / 3) * 320 + Math.floor((x * 2) / 3)];
    const e = [0, 1, 2].map((k) => vga8(pal[idx * 3 + k]));
    const offset = (y * W + x) * 2;
    const outs = [e, panel(firmware.readUInt16BE(offset)), panel(firmware.readUInt16LE(offset))];
    outs.forEach((c, s) => shots[s].set(c, (y * W + x) * 3));
    for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(outs[1][k] - e[k]));
  }
// Side by side with 8 px gaps.
const G = 8,
  TW = W * 3 + G * 2;
const img = new Uint8Array(TW * H * 3).fill(40);
shots.forEach((s, n) => {
  for (let y = 0; y < H; y++) img.set(s.subarray(y * W * 3, (y + 1) * W * 3), (y * TW + n * (W + G)) * 3);
});
const raw = new Uint8Array((TW * 3 + 1) * H);
for (let y = 0; y < H; y++) raw.set(img.subarray(y * TW * 3, (y + 1) * TW * 3), y * (TW * 3 + 1) + 1);
const chunk = (t: string, b: Uint8Array) => {
  const o = new Uint8Array(12 + b.length);
  const dv = new DataView(o.buffer);
  dv.setUint32(0, b.length);
  for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i);
  o.set(b, 8);
  dv.setUint32(8 + b.length, crc32(o.subarray(4, 8 + b.length)));
  return o;
};
const ihdr = new Uint8Array(13);
new DataView(ihdr.buffer).setUint32(0, TW);
new DataView(ihdr.buffer).setUint32(4, H);
ihdr.set([8, 2, 0, 0, 0], 8);
const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))];
writeFileSync(process.argv[2] ?? 'expected-vs-firmware.png', Buffer.concat(parts));
// 565 keeps 5 or 6 bits, so a channel can differ by up to 7 from the 8 bit original.
console.log(`worst channel difference, new firmware vs engine render: ${worst} (565 rounding allows up to 7)`);
process.exit(worst <= 7 ? 0 : 1);
