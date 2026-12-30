// GMCRACK's read-only tools and write-result screens, without animation delays.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PcExtras, type PcExtrasState } from '../src/retro/hacks/pcExtras';
import { runGmCrack } from '../src/retro/hacks/gmcrack';
import { FACTORY_SERIAL, regFile, registrationNumber } from '../src/retro/gmReg/registration';
import type { RetroHost } from '../src/retro/host';

let extras: PcExtras;
vi.mock('../src/retro/hacks/pcExtras', async (original) => ({
  ...(await original<typeof import('../src/retro/hacks/pcExtras')>()),
  pcExtras: () => extras,
}));
vi.mock('../src/retro/hacks/cracktro', async (original) => ({
  ...(await original<typeof import('../src/retro/hacks/cracktro')>()),
  sleep: async () => {},
  frame: () => () => {},
}));
afterEach(() => vi.restoreAllMocks());

function host(keys: string[] = []) {
  const rows = Array.from({ length: 25 }, () => Array<string>(80).fill(' '));
  const output: string[] = [];
  const write = (x: number, y: number, text: string) => {
    for (const c of text) rows[y][x++] = c;
  };
  const h = {
    screen: {
      put: (x: number, y: number, c: number) => write(x, y, String.fromCharCode(c)),
      write: (x: number, y: number, _attr: number, text: string) => write(x, y, text),
      fill: (x: number, y: number, x1: number, y1: number) => {
        for (; y <= y1; y++) rows[y].fill(' ', x, x1 + 1);
      },
      resetPalette: () => {},
      clear: () => rows.forEach((row) => row.fill(' ')),
      print: (text: string) => output.push(text),
    },
    keys: {
      next: async () => {
        output.push(rows.map((row) => row.join('')).join('\n'));
        const key = keys.shift();
        if (key === undefined) throw new Error('Unexpected key request');
        return { key };
      },
    },
    downloads: { list: () => ['sample'], isDeleted: () => false },
    catalog: async () => [{ id: 'sample', title: 'Sample', kind: 'shareware', original: true, exe: 'SAMPLE.EXE', gam: 'SAMPLE.GAM' }],
  } as unknown as RetroHost;
  return { h, output };
}

async function failedRead() {
  const store = { load: vi.fn().mockRejectedValue(new Error('Injected read failure')), update: vi.fn() };
  extras = new PcExtras(store);
  await extras.ready;
  return store;
}

describe('GMCRACK with unreadable settings', () => {
  it.each(['/K', '/R'])('still prints a key for %s without writing', async (sw) => {
    const store = await failedRead();
    const { h, output } = host();
    await runGmCrack(h, [sw, 'Teddy']);
    expect(output.join('')).toMatch(/Name: Teddy\nKey: {2}\d+ {3}\(serial \d+\)/);
    expect(output.join('')).not.toMatch(/couldn't|reload/i);
    expect(store.update).not.toHaveBeenCalled();
  });

  it.each(['3', '6', '7'])('opens read-only menu screen %s', async (choice) => {
    const store = await failedRead();
    const { h, output } = host([choice, 'Escape', 'Q']);
    await runGmCrack(h, []);
    const text = output.join('\n');
    expect(text).toContain(choice === '3' ? 'KEYGEN by' : choice === '6' ? 'cracking the sand since 1994' : 'DOC CHECK BYPASS LIST');
    expect(text).not.toMatch(/Reload the desk/);
    expect(store.update).not.toHaveBeenCalled();
  });

  it.each(['1', '2', '4', '5', '8'])('refuses menu writer %s without changing visit settings', async (choice) => {
    const store = await failedRead();
    const { h, output } = host([choice, 'Enter', 'Q']);
    await runGmCrack(h, []);
    expect(output.join('\n')).toMatch(/this visit's settings only/);
    expect(output.join('\n')).toContain('Saving is unavailable; nothing changed.');
    expect(extras.serial).toBe(FACTORY_SERIAL);
    expect(extras.cracked('sample')).toBeUndefined();
    expect(store.update).not.toHaveBeenCalled();
  });
});

describe('GMCRACK rejected writes', () => {
  it.each([
    { action: 'register', keys: ['1', ...'Teddy', 'Enter', ...String(registrationNumber('Teddy', FACTORY_SERIAL)), 'Enter', 'Enter', 'Q'], success: 'Done!' },
    { action: 'unregister', keys: ['2', 'Enter', 'Q'], success: 'Next time GM starts' },
    { action: 'RESERIAL', keys: ['8', 'R', 'Enter', 'Q'], success: 'Done!' },
    { action: 'crack', keys: ['4', '1', 'Enter', 'Q'], success: 'Cracked!' },
    { action: 'uncrack', keys: ['5', '1', 'Enter', 'Q'], success: 'is as its author made it' },
  ])('reports $action failure without claiming success', async ({ keys, success }) => {
    const initial: PcExtrasState = {
      reg: regFile('Teddy', FACTORY_SERIAL, String(registrationNumber('Teddy', FACTORY_SERIAL))),
      cracked: keys[0] === '5' ? [['sample', 5]] : [],
    };
    const update = vi.fn().mockRejectedValue(new Error('Injected write failure'));
    extras = new PcExtras({ load: async () => initial, update });
    const { h, output } = host([...keys]);
    await runGmCrack(h, []);
    expect(output.join('\n')).toContain("Couldn't save; nothing changed.");
    expect(output.join('\n')).not.toContain(success);
    expect(update).toHaveBeenCalledOnce();
    expect(extras.reg).toBe(initial.reg);
    expect(extras.serial).toBe(FACTORY_SERIAL);
    expect(extras.cracked('sample')).toBe(keys[0] === '5' ? 5 : undefined);
  });
});
