// The editor guide's screenshot alternatives describe the captured state.
import { expect, it } from 'vitest';
import guide from '../../docs/editor.md?raw';

it('describes Monster 0’s two frames and empty path in the monster screenshot', () => {
  const alt = guide.match(/!\[([^\]]+)\]\(screenshots\/editor\/06-monsters\.webp\)/)?.[1];
  expect(alt).toBeDefined();
  expect(alt).toMatch(/two animation frames/i);
  expect(alt).toMatch(/empty path editor/i);
  expect(alt).not.toMatch(/path drawn as corners/i);
});
