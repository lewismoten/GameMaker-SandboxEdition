// The jump strip must show the active disk's pixels, even when its frame indices stay the same.
import { afterEach, expect, it, vi } from 'vitest';
import { CHARBL, newBlockSet, parseBlocks, serializeBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import type { Pixels } from '@lewismoten/gamemaker-sandbox-tools/kit/pixels';

const fixture = vi.hoisted(() => ({ cbl: new Uint8Array() as Uint8Array<ArrayBufferLike>, writePng: vi.fn() }));
vi.mock('@lewismoten/gamemaker-sandbox-tools/kit/png', () => ({ writePng: fixture.writePng }));
vi.mock('./sim', () => ({
  GameSim: class {
    w = {
      cblk: parseBlocks(fixture.cbl, CHARBL),
      chr: { cseq: 0, cframe: 0, x: [0, 0], y: [19, 0], sequences: [{ frames: [{ pic1: 0, pic2: 1, orient: 0 }] }] },
    };
    async tick(): Promise<void> {}
    press(): void {}
    release(): void {}
  },
}));

const argv = process.argv;
afterEach(() => {
  process.argv = argv;
  vi.restoreAllMocks();
  fixture.writePng.mockClear();
});

it('distinguishes two disk CBLs with identical frame indices and different pixels', async () => {
  const strips: Uint8Array[] = [];
  for (const color of [37, 91]) {
    const blocks = newBlockSet('cbl');
    blocks[0].pixels.fill(color);
    blocks[1].pixels.fill(color + 1);
    // Keep a transparent hole to check that the strip's background shows through.
    blocks[0].pixels[0] = 255;
    fixture.cbl = serializeBlocks(blocks);
    process.argv = ['node', 'jumpProbe.ts', '.tmp'];
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.resetModules();
    await import('./jumpProbe');
    const strip = fixture.writePng.mock.lastCall![1] as Pixels;
    strips.push(strip.px.slice());
    // All three jump rows and every sampled tick must read the disk blocks.
    for (let row = 0; row < 3; row++) {
      for (let tick = 0; tick < 32; tick++) {
        expect(strip.get(tick * 22 + 2, row * 112 + 64)).toBe(color);
        expect(strip.get(tick * 22 + 1, row * 112 + 84)).toBe(color + 1);
        expect(strip.get(tick * 22 + 1, row * 112 + 64)).not.toBe(255);
      }
    }
  }
  expect(strips[0]).not.toEqual(strips[1]);
});
