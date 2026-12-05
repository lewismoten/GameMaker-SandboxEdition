// Built REC endings must be checked with their Escape intact, unlike demoCheck's extended runs.
import { expect, it, vi } from 'vitest';

it('accepts the exact recorded exits before the demoCheck-only trailing scene', async () => {
  const argv = process.argv;
  const exitCode = process.exitCode;
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    process.argv = ['node', 'replayAudit.ts', 'demo', 'colors', 'flicker', 'overhead', 'slippery-and-bouncy', 'twinkle'];
    await import('./replayAudit');
    expect(log.mock.calls).toEqual([
      ['colors', 'demo', 'PASS', 'ESC', '2,3', 481, 481, 483, ''],
      ['flicker', 'demo', 'PASS', 'ESC', '2', 892, 892, 894, ''],
      ['overhead', 'demo', 'PASS', 'ESC', '2,3,4,3,6,5,7,5,7', 1176, 1176, 1178, ''],
      ['slippery-and-bouncy', 'demo', 'PASS', 'ESC', '2,3,4', 1193, 1193, 1195, ''],
      ['twinkle', 'demo', 'PASS', 'ESC', '2', 681, 681, 683, ''],
    ]);
    expect(process.exitCode).not.toBe(1);
  } finally {
    process.argv = argv;
    process.exitCode = exitCode;
    log.mockRestore();
  }
}, 120000);
