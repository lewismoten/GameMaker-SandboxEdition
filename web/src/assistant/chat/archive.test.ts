// The archive's caps: retained text and the number of entries both stay bounded.
import { describe, expect, it } from 'vitest';
import { Archive } from './archive';

describe('Archive caps', () => {
  it('lets the oldest entries go past an entry cap, even when they are empty', () => {
    const a = new Archive();
    for (let i = 1; i <= 10_000; i++) a.add({ turn: i, role: 'assistant', text: '' });
    expect(a.entries.length).toBeLessThanOrEqual(1000);
    expect(a.entries.at(-1)!.turn).toBe(10_000);
    expect(a.entries[0].turn).toBe(10_000 - a.entries.length + 1);
  });
});
