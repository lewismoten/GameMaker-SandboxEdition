// Check which image the black-light print uses when the responsive poster settles.
import { afterEach, expect, it, vi } from 'vitest';
import { motenUv } from './motenUv';

afterEach(() => vi.unstubAllGlobals());

it.each([
  { complete: false, event: 'load', loaded: true },
  { complete: false, event: 'error', loaded: false },
  { complete: true, event: '', loaded: true },
  { complete: true, event: '', loaded: false },
])('selects the UV source when complete=$complete, event="$event", loaded=$loaded', ({ complete, event, loaded }) => {
  const shown = Object.assign(new EventTarget(), { currentSrc: './desk/poster.webp', complete, naturalWidth: complete && loaded ? 256 : 0 });
  const poster = { querySelector: () => shown };
  const desk = { querySelector: () => poster, classList: { contains: () => true } };
  const image = { src: '' };
  vi.stubGlobal(
    'Image',
    vi.fn(function () {
      return image;
    }),
  );
  vi.stubGlobal(
    'MutationObserver',
    vi.fn(function () {
      return { observe: vi.fn(), disconnect: vi.fn() };
    }),
  );

  const dispose = motenUv(desk as unknown as HTMLElement);
  if (!complete) {
    expect(image.src).toBe('');
    shown.complete = true;
    shown.naturalWidth = loaded ? 256 : 0;
    shown.dispatchEvent(new Event(event));
  }
  expect(image.src).toBe(loaded ? shown.currentSrc : './desk/moten-snow-to-software.jpg');
  dispose();
});
