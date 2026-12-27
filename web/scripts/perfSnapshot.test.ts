// Detached DOM is counted from the snapshot's detachedness field, and from the old "Detached " names without it.
import { describe, expect, it } from 'vitest';
import { summarizeSnapshot } from './perfSnapshot';

describe('summarizeSnapshot', () => {
  it('counts nodes whose detachedness is 2 (current Chromium) and totals each name', () => {
    const fields = ['type', 'name', 'id', 'self_size', 'edge_count', 'detachedness'];
    const strings = ['<div class="lib-room">', '<p>', '(GC roots)'];
    // two detached divs, one attached p, one synthetic root (left out)
    const nodes = [3, 0, 1, 40, 0, 2, 3, 0, 2, 40, 0, 2, 3, 1, 3, 20, 0, 1, 9, 2, 4, 0, 0, 0];
    const { by, detached } = summarizeSnapshot({ snapshot: { meta: { node_fields: fields } }, nodes, strings });
    expect(detached).toBe(2);
    expect(by.get('<div class="lib-room">')).toEqual([2, 80]);
    expect(by.has('(GC roots)')).toBe(false);
  });

  it('falls back to "Detached " names when the field is missing', () => {
    const fields = ['type', 'name', 'id', 'self_size', 'edge_count'];
    const strings = ['Detached HTMLDivElement', 'HTMLDivElement'];
    const nodes = [3, 0, 1, 10, 0, 3, 1, 2, 10, 0];
    expect(summarizeSnapshot({ snapshot: { meta: { node_fields: fields } }, nodes, strings }).detached).toBe(1);
  });
});
