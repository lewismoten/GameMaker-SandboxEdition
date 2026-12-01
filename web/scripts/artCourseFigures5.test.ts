// Trace the animation figures from their PNG outputs back to the buffers drawn with blit.
import { afterEach, expect, it, vi } from 'vitest';
import { Pixels } from '@lewismoten/gamemaker-sandbox-tools/kit/pixels';
import * as png from '@lewismoten/gamemaker-sandbox-tools/kit/png';

afterEach(() => vi.restoreAllMocks());

it('uses every composed strip in a saved animation figure', async () => {
  const blit = vi.spyOn(Pixels.prototype, 'blit');
  const write = vi.spyOn(png, 'writePng').mockImplementation(() => {});
  await import('./artCourseFigures5');

  const used = new Set(write.mock.calls.map(([, picture]) => picture));
  for (let i = blit.mock.calls.length - 1; i >= 0; i--) {
    const destination = blit.mock.contexts[i] as Pixels;
    expect(used.has(destination), `unused ${destination.w} × ${destination.h} buffer`).toBe(true);
    used.add(blit.mock.calls[i][0]);
  }
});
