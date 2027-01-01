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
      expect(await card.apply('Teddy', String(registrationNumber('Teddy', FACTORY_SERIAL)))).toEqual({
        error: expect.stringMatching(/couldn't save.*nothing changed/i),
      });
      expect(onRegistered).not.toHaveBeenCalled();
      expect(desk).toBe(card);
      expect(await card.apply('Teddy', String(registrationNumber('Teddy', FACTORY_SERIAL)))).toBeUndefined();
      expect(onRegistered).toHaveBeenCalledExactlyOnceWith('Teddy');
    } finally {
      done?.();
      stop();
    }
  });

  /** A store whose writes wait for release(); `update` counts them. */
  function heldStore() {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const update = vi.fn(async (change: (state: PcExtrasState | undefined) => PcExtrasState) => {
      await held;
      return change({});
    });
    return { update, release: () => release() };
  }

  function watchDesk() {
    const seen: { desk: RegDesk | null } = { desk: null };
    const stop = onRegDesk((current) => (seen.desk = current));
    return { seen, stop };
  }

  const NUMBER = String(registrationNumber('Teddy', FACTORY_SERIAL));

  it('registers once when the card is pressed twice while its save is pending', async () => {
    const { update, release } = heldStore();
    extras = new PcExtras({ load: async () => ({}), update });
    await extras.ready;
    const { seen, stop } = watchDesk();
    const onRegistered = vi.fn();
    const done = offerCardAtMenu(host(), onRegistered);
    try {
      const card = seen.desk!;
      const first = card.apply('Teddy', NUMBER);
      const second = card.apply('Teddy', NUMBER);
      release();
      expect(await Promise.all([first, second])).toEqual([undefined, undefined]);
      expect(onRegistered).toHaveBeenCalledExactlyOnceWith('Teddy');
      expect(update).toHaveBeenCalledOnce();
    } finally {
      done?.();
      stop();
    }
  });

  it('queues no card key for GM REGISTER on a double press', async () => {
    const { update, release } = heldStore();
    extras = new PcExtras({ load: async () => ({}), update });
    await extras.ready;
    const { seen, stop } = watchDesk();
    // GM REGISTER waits on its name question until the card's key arrives
    let wake!: (key: string) => void;
    const h = host();
    h.keys.next = () => new Promise((resolve) => (wake = (key) => resolve({ key } as never)));
    const pushed: string[] = [];
    h.keys.push = (k) => void (pushed.push(k.key), wake(k.key));
    try {
      const running = chk(h, ['REGISTER']);
      await vi.waitFor(() => expect(seen.desk).not.toBeNull());
      const card = seen.desk!;
      const presses = Promise.all([card.apply('Teddy', NUMBER), card.apply('Teddy', NUMBER)]);
      release();
      await presses;
      expect(await running).toBe('Teddy');
      expect(pushed).toEqual(['RegistrationCard']);
      expect(update).toHaveBeenCalledOnce();
    } finally {
      stop();
    }
  });

  it('tells no one when the card was taken away while its save was pending', async () => {
    const { update, release } = heldStore();
    extras = new PcExtras({ load: async () => ({}), update });
    await extras.ready;
    const { seen, stop } = watchDesk();
    const onRegistered = vi.fn();
    const takeAway = offerCardAtMenu(host(), onRegistered)!;
    try {
      const applied = seen.desk!.apply('Teddy', NUMBER);
      await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
      takeAway(); // GM exits
      release();
      expect(await applied).toEqual({ gone: true }); // so the card panel says nothing and leaves focus alone
      expect(onRegistered).not.toHaveBeenCalled();
      expect(extras.reg).toBe(registered('Teddy')); // the registration itself still saved
    } finally {
      stop();
    }
  });

  it('registers for the visit with a warning, not a refusal, when storage could not be read', async () => {
    extras = new PcExtras({
      load: async () => {
        throw new Error('Injected read failure');
      },
      update: vi.fn(),
    });
    await extras.ready;
    const { seen, stop } = watchDesk();
    const onRegistered = vi.fn();
    const done = offerCardAtMenu(host(), onRegistered);
    try {
      expect(await seen.desk!.apply('Teddy', NUMBER)).toEqual({ warning: expect.stringMatching(/this visit only/) });
      expect(onRegistered).toHaveBeenCalledExactlyOnceWith('Teddy');
      expect(seen.desk).toBeNull();
    } finally {
      done?.();
      stop();
    }
  });

  it.each([
    ['', NUMBER, 'name'],
    ['x'.repeat(40), NUMBER, 'name'],
    ['Teddy', '', 'number'],
    ['Teddy', '12a', 'number'],
    ['Gwinn', NUMBER, 'number'],
  ] as const)('refuses %j / %j and names the %s box', async (name, number, field) => {
    const update = vi.fn();
    extras = new PcExtras({ load: async () => ({}), update });
    await extras.ready;
    const { seen, stop } = watchDesk();
    const onRegistered = vi.fn();
    const done = offerCardAtMenu(host(), onRegistered);
    try {
      expect(await seen.desk!.apply(name, number)).toEqual({ error: expect.any(String), field });
      expect(onRegistered).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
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
