// Check the fidelity comparator's summary against single-frame RGB captures.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

function compare(redPixels: number, anchor = 0) {
  mkdirSync('../.tmp', { recursive: true });
  const dir = mkdtempSync('../.tmp/compare-');
  try {
    const prefix = join(dir, 'web');
    const capture = join(dir, 'dos.rgb');
    const frame = Buffer.alloc(320 * 200 * 3);
    writeFileSync(prefix + '.rgb', frame);
    writeFileSync(prefix + '.clocks', '0');
    for (let pixel = 0; pixel < redPixels; pixel++) frame[pixel * 3] = 255;
    writeFileSync(capture, frame);
    return spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/fidelity/compare.ts', prefix, capture, '320', '200', '0', String(anchor)], {
      encoding: 'utf8',
    });
  } finally {
    rmSync(dir, { recursive: true });
  }
}

it.each([
  [100, '0.9984', 0, 0],
  [1, '1.0000', 0, -1],
  [0, '1.0000', 1, -1],
] as const)('scores a black frame with %i red pixels in the DOS capture', (redPixels, mean, exact, firstBad) => {
  const result = compare(redPixels);
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(`mean identical-pixel share ${mean}; ${exact}/1 ticks identical; first game tick below 99.9%: ${firstBad}`);
});

it('rejects a comparison when every web tick precedes the anchor', () => {
  const result = compare(100, 1);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('No web ticks at or after anchor 1.');
  expect(result.stdout).not.toContain('mean identical-pixel share');
});
