// Windows program resources on a small made-up PE32+ file: reading, replacing, growing, and refusing.
import { describe, expect, it } from 'vitest';
import { buildResourceSection, MACHINE_X64, peChecksum, peLayout, readResources, RT, writeResources, type PeResource } from './peResources';

const r = (type: number | string, name: number | string, data: Uint8Array): PeResource => ({ type, name, lang: 1033, data, codepage: 0 });

/** A 64-bit program with .text, .rsrc (holding `resources`) and .reloc sections, and no code worth running. */
function tinyExe(resources: PeResource[]): Uint8Array {
  const exe = new Uint8Array(0x800);
  const dv = new DataView(exe.buffer);
  dv.setUint16(0, 0x5a4d, true);
  dv.setUint32(60, 0x40, true);
  const pe = 0x40;
  dv.setUint32(pe, 0x00004550, true);
  dv.setUint16(pe + 4, MACHINE_X64, true);
  dv.setUint16(pe + 6, 3, true);
  dv.setUint16(pe + 20, 240, true);
  const opt = pe + 24;
  dv.setUint16(opt, 0x20b, true);
  dv.setUint32(opt + 32, 0x1000, true);
  dv.setUint32(opt + 36, 0x200, true);
  dv.setUint32(opt + 56, 0x4000, true);
  dv.setUint32(opt + 108, 16, true);
  const dirs = opt + 112;
  const rsrc = buildResourceSection(resources, 0x2000);
  expect(rsrc.length).toBeLessThanOrEqual(0x200);
  const sections: [string, number, number, number, number][] = [
    ['.text', 0x1000, 0x200, 0x200, 0x60000020],
    ['.rsrc', 0x2000, 0x400, rsrc.length, 0x40000040],
    ['.reloc', 0x3000, 0x600, 0x0c, 0x42000040],
  ];
  sections.forEach(([name, va, ptr, vsize, flags], i) => {
    const h = opt + 240 + i * 40;
    for (let c = 0; c < name.length; c++) exe[h + c] = name.charCodeAt(c);
    dv.setUint32(h + 8, vsize, true);
    dv.setUint32(h + 12, va, true);
    dv.setUint32(h + 16, 0x200, true);
    dv.setUint32(h + 20, ptr, true);
    dv.setUint32(h + 36, flags, true);
  });
  exe.set(rsrc, 0x400);
  dv.setUint32(dirs + 2 * 8, 0x2000, true);
  dv.setUint32(dirs + 2 * 8 + 4, rsrc.length, true);
  dv.setUint32(dirs + 5 * 8, 0x3000, true);
  dv.setUint32(dirs + 5 * 8 + 4, 0x0c, true);
  dv.setUint32(0x600, 0x1000, true); // one relocation block, for the test to find after a move
  dv.setUint32(0x604, 0x0c, true);
  return exe;
}

const resources = [r(RT.RCDATA, 'GAME', new TextEncoder().encode('<p>game</p>')), r(RT.MANIFEST, 1, new TextEncoder().encode('<assembly/>'))];

describe('peResources', () => {
  it('reads the layout and resources of a program', () => {
    const exe = tinyExe(resources);
    const l = peLayout(exe);
    expect([l.machine, l.is64, l.dirCount]).toEqual([MACHINE_X64, true, 16]);
    expect(l.sections.map((s) => s.name)).toEqual(['.text', '.rsrc', '.reloc']);
    expect(readResources(exe)).toEqual([resources[0], resources[1]]);
  });

  it('grows the resource section, moving the relocations after it and fixing the headers', () => {
    const big = r(RT.RCDATA, 'GAME', new Uint8Array(0x1800).fill(7));
    const out = writeResources(tinyExe(resources), [big, resources[1]]);
    expect(readResources(out)).toEqual([big, resources[1]]);
    const l = peLayout(out);
    const dv = new DataView(out.buffer);
    const [, rsrc, reloc] = l.sections;
    expect(reloc.ptr).toBe(rsrc.ptr + rsrc.raw);
    expect(reloc.va).toBe(0x4000);
    expect(dv.getUint32(l.dirs + 5 * 8, true)).toBe(reloc.va);
    expect(dv.getUint32(reloc.ptr, true)).toBe(0x1000); // the relocation block came along
    expect(dv.getUint32(l.opt + 56, true)).toBe(0x5000); // SizeOfImage
    expect(dv.getUint32(l.opt + 64, true)).toBe(peChecksum(out, l.opt + 64));
    expect(out.length).toBe(reloc.ptr + reloc.raw);
  });

  it('sorts named entries before numbered ones and keeps names upper case', () => {
    const one = (type: number | string, name: number | string, n: number) => r(type, name, Uint8Array.of(n));
    const section = buildResourceSection([one(10, 7, 1), one(10, 'GAME', 2), one(3, 1, 3), one(10, 'INFO', 4)], 0x1000);
    const dv = new DataView(section.buffer);
    expect([dv.getUint16(12, true), dv.getUint16(14, true)]).toEqual([0, 2]); // two numbered types
    expect(dv.getUint32(16, true)).toBe(3); // icons first
    expect(() => buildResourceSection([one(10, 'game', 1)], 0x1000)).toThrow(/upper case/);
  });

  it('refuses a signed program, and anything that is not one', () => {
    expect(() => peLayout(new TextEncoder().encode('not a program at all, not at all, no, not even a little bit.....'))).toThrow(/MZ/);
    const signed = tinyExe(resources);
    const l = peLayout(signed);
    new DataView(signed.buffer).setUint32(l.dirs + 4 * 8 + 4, 16, true);
    expect(() => writeResources(signed, [])).toThrow(/signed/);
  });
});
