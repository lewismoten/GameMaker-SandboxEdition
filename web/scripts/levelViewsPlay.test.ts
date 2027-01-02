// A missing game disk must make a full scan fail before it reports success with stale metadata.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { scanLevelViews } from './levelViewsPlay';

it('reports the first missing built disk in a full scan', async () => {
  const gamesDir = mkdtempSync(join(tmpdir(), 'level-views-'));
  try {
    await expect(scanLevelViews(gamesDir)).rejects.toThrow(/Level Maps scan needs a built disk with a \.gam file/);
  } finally {
    rmSync(gamesDir, { recursive: true, force: true });
  }
});
