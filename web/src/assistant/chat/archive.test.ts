// The archive's caps: retained text and the number of entries both stay bounded.
import { describe, expect, it } from 'vitest';
import { Archive } from './archive';

describe('Archive caps', () => {
  it('lets the oldest entries go past an entry cap, even when they are empty', () => {
    const a = new Archive();
    const cap = 1000;
    for (let turn = 1; turn <= cap + 2; turn++) a.add({ turn, role: 'assistant', text: '' });
    expect(a.entries.map((entry) => entry.turn)).toEqual(Array.from({ length: cap }, (_, i) => i + 3));
  });
});
