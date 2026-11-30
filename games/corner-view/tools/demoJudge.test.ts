// The Corner View demo check rejects replay errors, incomplete or extra scenes, and unplayed keys separately.
import { expect, it } from 'vitest';
import { judgeDemo } from './demoJudge';

const good = { scenes: [2, 3, 4, 1], keysLeft: 0 };

it('passes a clean replay', () => expect(judgeDemo(good)).toBeUndefined());
it('fails when an error was captured in the ending', () => {
  expect(judgeDemo({ ...good, error: new Error('boom in the ending') })).toMatch(/boom in the ending/);
});
it.each([null, false, 0, ''])('fails when the captured error is %j', (error) => {
  expect(judgeDemo({ ...good, error })).toMatch(/replay stopped on an error/);
});
it('fails on an extra scene after the ending with no replay error or unplayed keys', () => {
  expect(judgeDemo({ ...good, scenes: [...good.scenes, 2] })).toMatch(/got 2 3 4 1 2/);
});
it('fails on a skipped scene', () => {
  expect(judgeDemo({ scenes: [2, 3, 1], keysLeft: 0 })).toMatch(/expected scenes/);
});
it('fails on unplayed keys with a complete scene trail and no replay error', () => {
  expect(judgeDemo({ ...good, keysLeft: 5 })).toMatch(/5 keys unplayed/);
});
