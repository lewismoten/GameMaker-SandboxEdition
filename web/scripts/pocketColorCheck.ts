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
// The text of the `static <type> name(...) { ... }` definition, found by matching braces (skipping comments,
// strings and character literals) so the layout of the firmware source does not matter.
function definition(name: string): string {
  const head = board.match(new RegExp(`^[ \\t]*static\\s+[\\w:<>*& ]+?\\b${name}\\s*\\([^;{}]*\\)\\s*\\{`, 'm'));
  if (!head || head.index === undefined) throw new Error(`Cannot find the firmware definition of ${name} in src/main.cpp`);
  let i = head.index + head[0].length,
    depth = 1;
  while (i < board.length && depth > 0) {
    const c = board[i];
    if (c === '/' && board[i + 1] === '/') i = board.indexOf('\n', i) < 0 ? board.length : board.indexOf('\n', i);
    else if (c === '/' && board[i + 1] === '*') i = board.indexOf('*/', i + 2) < 0 ? board.length : board.indexOf('*/', i + 2) + 1;
    else if (c === '"' || c === "'") {
      for (i++; i < board.length && board[i] !== c; i++) if (board[i] === '\\') i++;
    } else if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  if (depth) throw new Error(`Unbalanced braces in the firmware definition of ${name}`);
  return board.slice(head.index, i);
}

// The firmware fills `pal` in three places: setPalette6 (cards), startGame and refreshPalette (the level, used
// during play). Only refreshPalette is compiled here, so the other copies must read the same.
const loops = [...board.matchAll(/pal\[i\]\s*=\s*panel565\(([^;]*)\);/g)].map((m) => m[1].replace(/\s+/g, '').replace(/p768|assets\.pal/g, 'SRC'));
if (loops.length < 2 || new Set(loops).size !== 1)
  throw new Error(`The firmware's palette loops no longer match each other: ${[...new Set(loops)].join(' | ')}`);

// What the firmware passes to the panel library's setSwapBytes decides the byte order on the wire.
const swap = board.match(/\bsetSwapBytes\(\s*(true|false)\s*\)/);
if (!swap) throw new Error('Cannot find tftHw.setSwapBytes(...) in src/main.cpp');

const scratch = mkdtempSync(join(tmpdir(), 'pocket-color-'));
let firmware: Buffer;
try {
  writeFileSync(join(scratch, 'pocketColorFirmware.inc'), ['panel565', 'refreshPalette', 'drawRegion'].map(definition).join('\n'));
  const exe = join(scratch, 'pocket-color');
  const host = fileURLToPath(new URL('./pocketColorHost.cpp', import.meta.url));
  execFileSync('c++', ['-std=c++17', '-O1', `-DPOCKET_SWAP_BYTES=${swap[1] === 'true' ? 1 : 0}`, '-I', src, '-I', scratch, host, '-o', exe], {
    stdio: 'inherit',
    timeout: 120_000,
  });
  firmware = execFileSync(exe, {
    input: Buffer.concat([Uint8Array.of(OX, OY), map.blocks, pal, blocks]),
    stdio: ['pipe', 'pipe', 'inherit'],
    timeout: 60_000,
    maxBuffer: 1 << 26,
  });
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
let worst = 0,
  wrong = 0;
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const idx = exp.px[Math.floor((y * 2) / 3) * 320 + Math.floor((x * 2) / 3)];
    const e = [0, 1, 2].map((k) => vga8(pal[idx * 3 + k]));
    const offset = (y * W + x) * 2;
    const outs = [e, panel(firmware.readUInt16BE(offset)), panel(firmware.readUInt16LE(offset))];
    outs.forEach((c, s) => shots[s].set(c, (y * W + x) * 3));
    for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(outs[1][k] - e[k]));
    // The 6-bit palette is exact to RGB565: the word must be those top bits, nothing looser.
    const e8 = [0, 1, 2].map((k) => vga8(pal[idx * 3 + k]));
    if (firmware.readUInt16BE(offset) !== (((e8[0] >> 3) << 11) | ((e8[1] >> 2) << 5) | (e8[2] >> 3))) wrong++;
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
console.log(`pixels whose RGB565 word is not the engine color's top 5/6/5 bits: ${wrong} of ${W * H}`);
process.exit(worst <= 7 && wrong === 0 ? 0 : 1);
