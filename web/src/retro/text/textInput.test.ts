// Input ownership during asynchronous text-mode operations and return to the next prompt.
import { expect, it, vi } from 'vitest';
import { key, ProgramAborted, TextKeys } from './textInput';

it('discards operation keys but delivers Escape and Stop immediately and releases the next prompt', async () => {
  const keys = new TextKeys();
  keys.push(key('r'));
  const interrupt = vi.fn();
  const unwatch = keys.onInterrupt(interrupt, { discardKeys: true });
  keys.push(key('r'));
  expect(keys.poll()).toBeUndefined();
  keys.push(key('Escape'));
  expect(interrupt).toHaveBeenCalledOnce();
  expect(keys.poll()).toBeUndefined();
  keys.abort();
  expect(interrupt).toHaveBeenCalledTimes(2);
  await expect(keys.next()).rejects.toBeInstanceOf(ProgramAborted);
  unwatch();
  keys.resume();
  keys.type('dir\n');
  expect(keys.poll()?.key).toBe('d');
  expect(keys.poll()?.key).toBe('i');
  expect(keys.poll()?.key).toBe('r');
  expect(keys.poll()?.key).toBe('Enter');
  keys.push(key('Escape'));
  expect(keys.poll()?.key).toBe('Escape');
});

it('preserves queued keys after cancellation for the following prompt', async () => {
  const keys = new TextKeys();
  keys.type('rr');
  keys.push(key('Escape'));
  keys.type('dir\n');
  const interrupt = vi.fn();
  const unwatch = keys.onInterrupt(interrupt, { discardKeys: true });
  expect(interrupt).toHaveBeenCalledOnce();
  unwatch();
  expect((await keys.next()).key).toBe('d');
  expect((await keys.next()).key).toBe('i');
  expect((await keys.next()).key).toBe('r');
  expect((await keys.next()).key).toBe('Enter');
  expect(keys.poll()).toBeUndefined();
});

it('keeps ordinary input when interruption is only observed', () => {
  const keys = new TextKeys();
  keys.push(key('x'));
  const unwatch = keys.onInterrupt(vi.fn());
  keys.push(key('r'));
  unwatch();
  expect(keys.poll()?.key).toBe('x');
  expect(keys.poll()?.key).toBe('r');
});
