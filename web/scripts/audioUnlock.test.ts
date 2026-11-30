// Exercise the audit's injected hook without changing the host's EventTarget prototype.
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { addInitScript, stop } = vi.hoisted(() => ({ addInitScript: vi.fn(), stop: vi.fn() }));
vi.mock('./perfLib', () => ({
  arg: (name: string) => (name === 'engines' ? 'chromium' : name === 'page' ? 'desk' : undefined),
  headlessShell: vi.fn(),
  target: () => ({ base: 'http://localhost', stop }),
}));
vi.mock('playwright-core', () => ({
  devices: { 'iPhone 13': {} },
  chromium: { launch: vi.fn() },
  webkit: {},
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});
afterEach(() => vi.restoreAllMocks());

async function instrument() {
  const { chromium } = await import('playwright-core');
  addInitScript.mockImplementation(() => {
    throw new Error('Captured hook');
  });
  vi.mocked(chromium).launch.mockResolvedValue({
    close: vi.fn(),
    newContext: () => ({ newPage: () => ({ addInitScript }) }),
  } as never);
  await expect(import('./audioUnlock')).rejects.toThrow('Captured hook');
  expect(stop).toHaveBeenCalledOnce();
  const hook = addInitScript.mock.calls[0][0] as () => void;
  const sandbox = {
    EventTarget: class extends EventTarget {},
    window: {
      AudioContext: class {
        state = 'running';
      },
      __made: [] as { inInput: boolean }[],
    },
    performance,
  };
  runInNewContext(`(${hook.toString()})()`, sandbox);
  return sandbox;
}

it('deduplicates the same input listener and removes it by its original identity', async () => {
  const { EventTarget: Target } = await instrument();
  const target = new Target();
  const listener = vi.fn();
  target.addEventListener('click', listener);
  target.addEventListener('click', listener);
  target.dispatchEvent(new Event('click'));
  expect(listener).toHaveBeenCalledOnce();
  target.removeEventListener('click', listener);
  target.dispatchEvent(new Event('click'));
  expect(listener).toHaveBeenCalledOnce();
});

it('matches removal by capture while keeping other event types and targets', async () => {
  const { EventTarget: Target } = await instrument();
  const a = new Target();
  const b = new Target();
  const listener = vi.fn();
  a.addEventListener('click', listener, { capture: true });
  a.addEventListener('click', listener, { capture: false });
  a.addEventListener('keydown', listener);
  b.addEventListener('click', listener);
  a.removeEventListener('click', listener, { capture: true });
  a.dispatchEvent(new Event('click'));
  expect(listener).toHaveBeenCalledTimes(1);
  a.removeEventListener('click', listener, { capture: false });
  a.dispatchEvent(new Event('click'));
  expect(listener).toHaveBeenCalledTimes(1);
  a.dispatchEvent(new Event('keydown'));
  b.dispatchEvent(new Event('click'));
  expect(listener).toHaveBeenCalledTimes(3);
});

it('preserves object listeners, once, abort signals and input-depth recording', async () => {
  const { EventTarget: Target, window: w } = await instrument();
  const target = new Target();
  const listener = {
    handleEvent: vi.fn(() => {
      new w.AudioContext();
    }),
  };
  target.addEventListener('click', listener, { once: true });
  target.dispatchEvent(new Event('click'));
  target.dispatchEvent(new Event('click'));
  expect(listener.handleEvent).toHaveBeenCalledOnce();
  expect(w.__made).toMatchObject([{ inInput: true }]);
  new w.AudioContext();
  expect(w.__made[1]).toMatchObject({ inInput: false });
  target.addEventListener('click', listener);
  target.removeEventListener('click', listener);
  target.dispatchEvent(new Event('click'));
  expect(listener.handleEvent).toHaveBeenCalledOnce();
  const controller = new AbortController();
  target.addEventListener('click', listener, { signal: controller.signal });
  controller.abort();
  target.dispatchEvent(new Event('click'));
  expect(listener.handleEvent).toHaveBeenCalledOnce();
});
