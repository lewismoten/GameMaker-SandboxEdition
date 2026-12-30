// PcExtras, what GMCRACK and registration changed on the desk PC: PLAYGAME.REG kept (or kept
// deleted), and merging what was stored.
import { describe, expect, it, vi } from 'vitest';
import { PcExtras, type PcExtrasState } from '../src/retro/hacks/pcExtras';
import { FACTORY_SERIAL as SERIAL, defaultReg, checkRegistration } from '../src/retro/gmReg/registration';

const DEFAULT_REG = defaultReg(SERIAL);

const memory = (start?: PcExtrasState) => {
  let v = start;
  return { load: async () => v, update: async (change: (current: PcExtrasState | undefined) => PcExtrasState) => (v = change(v)), get: () => v };
};

describe('PcExtras', () => {
  it('comes unregistered, and keeps a deleted PLAYGAME.REG deleted', async () => {
    const store = memory();
    const x = new PcExtras(store);
    await x.ready;
    expect(x.reg).toBe(DEFAULT_REG);
    expect(checkRegistration(x.reg, SERIAL).kind).toBe('check');
    x.setReg(null);
    await x.saved();
    const again = new PcExtras(store);
    await again.ready;
    expect(again.reg).toBeNull();
  });

  it('merges what was stored with changes made before it loaded', async () => {
    const store = memory({ cracked: [['teddy', 5]], question: 3 });
    const x = new PcExtras(store, () => 9);
    x.setCracked('pac', true);
    await x.saved();
    expect(x.cracked('teddy')).toBe(5);
    expect(x.cracked('pac')).toBe(9);
    expect(store.get()?.question).toBe(3);
    x.setCracked('teddy', false);
    expect(x.cracked('teddy')).toBeUndefined();
  });

  it('refuses writes queued before and after a failed initial load', async () => {
    const store = memory({ question: 3 });
    vi.spyOn(store, 'load').mockRejectedValueOnce(new Error('Injected read failure'));
    const update = vi.spyOn(store, 'update');
    const pc = new PcExtras(store);
    pc.setQuestion(7);
    expect(await pc.saved()).toBe(false);
    pc.setSerial(7207);
    expect(await pc.saved()).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(store.get()).toEqual({ question: 3 });
  });

  it('keeps the serial in PLAYGAME.EXE, factory unless RESERIAL changed it', async () => {
    const store = memory();
    const x = new PcExtras(store);
    await x.ready;
    expect(x.serial).toBe(SERIAL);
    x.setSerial(SERIAL + 1); // not a serial: ignored
    expect(x.serial).toBe(SERIAL);
    x.setSerial(7 * 1029 + 4);
    await x.saved();
    const again = new PcExtras(store);
    await again.ready;
    expect(again.serial).toBe(7 * 1029 + 4);
    again.setSerial(SERIAL);
    await again.saved();
    expect(store.get()?.serial).toBeUndefined();
    expect(new PcExtras(memory({ serial: 12 })).serial).toBe(SERIAL); // a bad stored one reads as factory
  });

  it('notifies listeners and onChange again when a rejected update rolls back', async () => {
    const store = memory();
    vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('Injected write failure'));
    const pc = new PcExtras(store, () => 9);
    const seen: (number | undefined)[] = [];
    const changed: (number | undefined)[] = [];
    pc.listen(() => seen.push(pc.cracked('teddy')));
    pc.onChange = () => changed.push(pc.cracked('teddy'));
    await pc.ready;
    pc.setCracked('teddy', true);
    expect(seen).toEqual([undefined, 9]);
    expect(await pc.saved()).toBe(false);
    expect(pc.cracked('teddy')).toBeUndefined();
    expect(seen).toEqual([undefined, 9, undefined]);
    expect(changed).toEqual([9, undefined]);
    expect(store.get()).toBeUndefined();
  });

  it("announces another tab's changes pulled in by a successful update", async () => {
    const store = memory();
    const pc = new PcExtras(store);
    const seen: (number | undefined)[] = [];
    pc.listen(() => seen.push(pc.cracked('teddy')));
    await pc.ready;
    await store.update(() => ({ cracked: [['teddy', 5]] }));
    pc.setQuestion(3);
    expect(await pc.saved()).toBe(true);
    expect(seen).toEqual([undefined, undefined, 5]);
    expect(pc.cracked('teddy')).toBe(5);
    expect(store.get()?.question).toBe(3);
  });

  it('keeps later optimistic changes visible during a rollback and avoids duplicate success notices', async () => {
    const store = memory();
    vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('Injected write failure'));
    const pc = new PcExtras(store);
    const seen: [number | undefined, number][] = [];
    pc.listen(() => seen.push([pc.question, pc.serial]));
    await pc.ready;
    pc.setQuestion(3);
    pc.setSerial(7207);
    expect(await pc.saved()).toBe(true);
    expect(seen).toEqual([
      [undefined, SERIAL],
      [3, SERIAL],
      [3, 7207],
      [undefined, 7207],
    ]);
    expect(store.get()).toEqual({ serial: 7207 });
  });
});
