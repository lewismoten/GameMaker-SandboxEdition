// Registration waits for storage before the DOS screen or desk card announces success.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PcExtras, type PcExtrasState } from '../hacks/pcExtras';
import { chk, offerCardAtMenu } from './chk';
import { onRegDesk, setRegDesk, type RegDesk } from './regDesk';
import { FACTORY_SERIAL, regFile, registrationNumber } from './registration';
import { errorBox } from '../text/textUi';
import type { RetroHost } from '../host';

let extras: PcExtras;
vi.mock('../hacks/pcExtras', async (original) => ({
  ...(await original<typeof import('../hacks/pcExtras')>()),
  pcExtras: () => extras,
}));
vi.mock('../text/textUi', async (original) => ({
  ...(await original<typeof import('../text/textUi')>()),
  errorBox: vi.fn(async () => 'Enter'),
}));
afterEach(() => {
  setRegDesk(null);
  vi.clearAllMocks();
});

const registered = (name: string) => regFile(name, FACTORY_SERIAL, String(registrationNumber(name, FACTORY_SERIAL)));

function host() {
  const keys = [...'Teddy', 'Enter', ...String(registrationNumber('Teddy', FACTORY_SERIAL)), 'Enter'];
  return {
    screen: { gameMakerColors: vi.fn(), fill: vi.fn(), box: vi.fn(), write: vi.fn(), window: vi.fn(), restore: vi.fn() },
    keys: {
      next: async () => {
        const key = keys.shift();
        if (!key) throw new Error('Unexpected key request');
        return { key };
      },
      push: vi.fn(),
    },
  } as unknown as RetroHost;
}

describe('CHK registration save results', () => {
  it('does not announce a card registration until the write finishes', async () => {
    let finish!: () => void;
    let start!: () => void;
    const updating = new Promise<void>((resolve) => {
      start = resolve;
    });
    const update = vi.fn(
      (change: (current: PcExtrasState | undefined) => PcExtrasState) =>
        new Promise<PcExtrasState>((resolve) => {
          finish = () => resolve(change({}));
          start();
        }),
    );
    extras = new PcExtras({ load: async () => ({}), update });
    await extras.ready;
    let desk: RegDesk | null = null;
    const stop = onRegDesk((current) => {
      desk = current;
    });
    const onRegistered = vi.fn();
    const done = offerCardAtMenu(host(), onRegistered);
    try {
      const applied = desk!.apply('Teddy', String(registrationNumber('Teddy', FACTORY_SERIAL)));
      expect(onRegistered).not.toHaveBeenCalled();
      await updating;
      finish();
      expect(await applied).toBeUndefined();
      expect(onRegistered).toHaveBeenCalledExactlyOnceWith('Teddy');
    } finally {
      done?.();
      stop();
    }
  });

  it('returns a failed card save to the card and leaves registration available to retry', async () => {
    const update = vi
      .fn()
      .mockRejectedValueOnce(new Error('Injected write failure'))
      .mockImplementationOnce(async (change: (state: PcExtrasState | undefined) => PcExtrasState) => change({}));
    extras = new PcExtras({ load: async () => ({}), update });
    await extras.ready;
    let desk: RegDesk | null = null;
    const stop = onRegDesk((current) => {
      desk = current;
    });
    const onRegistered = vi.fn();
    const done = offerCardAtMenu(host(), onRegistered);
    try {
      const card = desk!;
      expect(await card.apply('Teddy', String(registrationNumber('Teddy', FACTORY_SERIAL)))).toMatch(/couldn't save.*nothing changed/i);
      expect(onRegistered).not.toHaveBeenCalled();
      expect(desk).toBe(card);
      expect(await card.apply('Teddy', String(registrationNumber('Teddy', FACTORY_SERIAL)))).toBeUndefined();
      expect(onRegistered).toHaveBeenCalledExactlyOnceWith('Teddy');
    } finally {
      done?.();
      stop();
    }
  });

  it.each([false, true])('GM REGISTER reports the settled write result (saved=%s)', async (saved) => {
    const initial = { reg: registered('Original') };
    const update = async (change: (state: PcExtrasState | undefined) => PcExtrasState) => {
      if (!saved) throw new Error('Injected write failure');
      return change(initial);
    };
    extras = new PcExtras({ load: async () => initial, update });
    expect(await chk(host(), ['REGISTER'])).toBe(saved ? 'Teddy' : 'Original');
    expect(errorBox).toHaveBeenCalledWith(
      expect.anything(),
      saved ? 'REGISTRATION   COMPLETE' : "Couldn't save registration; nothing changed.",
      expect.any(String),
    );
    expect(extras.reg).toBe(registered(saved ? 'Teddy' : 'Original'));
  });

  it('keeps read-failure registration in memory and warns that it is this visit only', async () => {
    const update = vi.fn();
    extras = new PcExtras({
      load: async () => {
        throw new Error('Injected read failure');
      },
      update,
    });
    expect(await chk(host(), ['REGISTER'])).toBe('Teddy');
    expect(errorBox).toHaveBeenCalledWith(expect.anything(), "Couldn't save; registration is this visit only.", expect.any(String));
    expect(update).not.toHaveBeenCalled();
  });
});
