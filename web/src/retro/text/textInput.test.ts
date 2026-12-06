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

it.each(['Escape', 'Stop'])('uses the registration snapshot and skips removals during %s', (event) => {
  const keys = new TextKeys();
  const calls: string[] = [];
  keys.onInterrupt(() => {
    calls.push('A');
    removeB();
    keys.onInterrupt(() => calls.push('C'));
  });
  const removeB = keys.onInterrupt(() => calls.push('B'));
  keys.onInterrupt(() => calls.push('D'));
  if (event === 'Stop') keys.abort();
  else keys.push(key('Escape'));
  // Stop-time joiners receive their immediate notice, outside the original snapshot.
  expect(calls).toEqual(event === 'Stop' ? ['A', 'C', 'D'] : ['A', 'D']);
});

it.each(['Escape', 'Stop'])('does not revisit a bounded self-rearming listener during %s', (event) => {
  const keys = new TextKeys();
  let calls = 0;
  let unwatch = () => {};
  const listener = () => {
    calls++;
    unwatch();
    // Cap this so the old live iteration fails without hanging the test runner.
    if (calls < 4) unwatch = keys.onInterrupt(listener);
  };
  unwatch = keys.onInterrupt(listener);
  if (event === 'Stop') keys.abort();
  else keys.push(key('Escape'));
  // Each new Stop registration gets one immediate notice; Escape never visits joiners.
  expect(calls).toBe(event === 'Stop' ? 4 : 1);
});

it.each(['Escape', 'Stop'])('skips a removed registration even if the same callback is registered again during %s', (event) => {
  const keys = new TextKeys();
  const listener = vi.fn();
  let replace = true;
  keys.onInterrupt(() => {
    if (!replace) return;
    replace = false;
    unwatch();
    keys.onInterrupt(listener);
  });
  const unwatch = keys.onInterrupt(listener);
  if (event === 'Stop') keys.abort();
  else keys.push(key('Escape'));
  expect(listener).toHaveBeenCalledTimes(event === 'Stop' ? 1 : 0);
  keys.resume();
  keys.push(key('Escape'));
  expect(listener).toHaveBeenCalledTimes(event === 'Stop' ? 2 : 1);
});

it.each(['Escape', 'Stop'])('notifies remaining listeners after a subscriber throws during %s', (event) => {
  const keys = new TextKeys();
  const failure = new Error('interrupt failed');
  keys.onInterrupt(() => {
    throw failure;
  });
  const remaining = vi.fn();
  keys.onInterrupt(remaining);
  expect(() => (event === 'Stop' ? keys.abort() : keys.push(key('Escape')))).toThrow(failure);
  expect(remaining).toHaveBeenCalledOnce();
});

it('reports multiple subscriber failures after notifying every remaining subscriber', () => {
  const keys = new TextKeys();
  const failures = [new Error('first subscriber'), new Error('second subscriber')];
  for (const failure of failures)
    keys.onInterrupt(() => {
      throw failure;
    });
  const remaining = vi.fn();
  keys.onInterrupt(remaining);
  let reported: unknown;
  try {
    keys.abort();
  } catch (error) {
    reported = error;
  }
  expect(remaining).toHaveBeenCalledOnce();
  expect(reported).toBeInstanceOf(AggregateError);
  expect((reported as AggregateError).errors).toEqual(failures);
});

it('continues Stop dispatch after a joining listener fails its immediate notice', () => {
  const keys = new TextKeys();
  const failure = new Error('joining subscriber');
  const joiner = vi.fn(() => {
    throw failure;
  });
  const unwatch = keys.onInterrupt(() => keys.onInterrupt(joiner));
  const remaining = vi.fn();
  keys.onInterrupt(remaining);
  expect(() => keys.abort()).toThrow(failure);
  expect(remaining).toHaveBeenCalledOnce();
  unwatch();
  keys.resume();
  keys.push(key('Escape'));
  expect(joiner).toHaveBeenCalledOnce();
  expect(remaining).toHaveBeenCalledTimes(2);
});

it('rejects and detaches all old readers before notifying a throwing Stop subscriber', async () => {
  const keys = new TextKeys();
  const oldReads = [keys.next(), keys.next()];
  const settled = Promise.allSettled(oldReads);
  const failure = new Error('interrupt failed');
  keys.onInterrupt(() => {
    // Even synchronous input from a subscriber cannot reach a stopped reader.
    keys.push(key('stale'));
    throw failure;
  });
  expect(() => keys.abort()).toThrow(failure);
  keys.resume();
  keys.clear();
  const newRead = keys.next();
  keys.type('x');
  expect(await settled).toEqual([
    { status: 'rejected', reason: expect.any(ProgramAborted) },
    { status: 'rejected', reason: expect.any(ProgramAborted) },
  ]);
  expect((await newRead).key).toBe('x');
});

it.each(['Escape', 'Stop'])('rolls back a registration whose immediate %s notice throws', (event) => {
  const keys = new TextKeys();
  if (event === 'Stop') keys.abort();
  else keys.push(key('Escape'));
  const failure = new Error('immediate notice failed');
  const listener = vi.fn(() => {
    throw failure;
  });
  expect(() => keys.onInterrupt(listener, { discardKeys: true })).toThrow(failure);
  keys.resume();
  keys.type('x');
  keys.push(key('Escape'));
  expect(listener).toHaveBeenCalledOnce();
  expect(keys.poll()?.key).toBe('x');
  expect(keys.poll()?.key).toBe('Escape');
});
