// The desk keyboard's printed template stays legible, and its landscape touch keys work in sight of the CRT.
import type { Browser, Locator } from 'playwright-core';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { assertTheme, forceTheme } from './forceTheme';
import { launch } from './perfLib';

let browser: Browser;
beforeAll(async () => {
  browser = await launch();
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

interface Box {
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** In the page: each word's painted text box and its button's box, and the boxes of what clips it. */
function measureTemplate(template: Element) {
  const box = (name: string, r: DOMRect) => ({ name, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  const words = [...template.querySelectorAll('.kt-label, .kt-brand')].map((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return {
      text: box(el.textContent ?? '', range.getBoundingClientRect()),
      button: el.matches('button') ? box(el.textContent ?? '', el.getBoundingClientRect()) : undefined,
    };
  });
  const clips: Box[] = [];
  for (let el = template.parentElement; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.overflowX !== 'visible' || style.overflowY !== 'visible') clips.push(box(el.className || el.tagName, el.getBoundingClientRect()));
  }
  clips.push(box('viewport', new DOMRect(0, 0, innerWidth, innerHeight)));
  return { words, clips };
}

/** Boxes closer than `gap` px apart, in any direction. */
const intersects = (a: Box, b: Box, gap: number) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

function overlaps(boxes: Box[], gap = 0): string[] {
  const found: string[] = [];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => intersects(a, b, gap) && found.push(`${a.name} × ${b.name}`)));
  return found;
}

it.each([390, 375, 360, 320, 667, 844, 1440].flatMap((width) => (['light', 'dark'] as const).map((theme) => ({ width, theme }))))(
  'prints every template word apart and whole at $width px ($theme)',
  async ({ width, theme }) => {
    const context = await browser.newContext({
      viewport: { width, height: ({ 390: 844, 375: 812, 360: 740, 320: 568, 667: 375, 844: 390 } as Record<number, number>)[width] ?? 900 },
    });
    try {
      await forceTheme(context, theme);
      const page = await context.newPage();
      await page.goto(`${inject('appBase')}/#/desk`, { waitUntil: 'commit' });
      const template = page.getByRole('group', { name: 'Game-Maker key template' });
      await template.waitFor({ timeout: 60_000 });
      await assertTheme(page, theme);
      await template.scrollIntoViewIfNeeded(); // below the fold on a short phone
      // the board may still be settling its scale: measure once two reads agree
      let last = '';
      await expect
        .poll(
          async () => {
            const now = JSON.stringify(await template.evaluate(measureTemplate));
            const same = now === last;
            last = now;
            return same;
          },
          { timeout: 10_000 }, // a busy machine can take more than the default second to settle
        )
        .toBe(true);
      const { words, clips } = JSON.parse(last) as ReturnType<typeof measureTemplate>;
      expect(words.map((w) => w.text.name)).toEqual(['Quit', 'Help', 'Status', 'Music', 'Sound', 'Save', 'Load', 'Joy', 'Setup', 'About', 'GAME-MAKER SE']);
      // the printed words stand at least a pixel apart, so neighbors don't read as one word
      expect(
        overlaps(
          words.map((w) => w.text),
          1,
        ),
      ).toEqual([]);
      // on a phone the words print without a padded target, so their buttons can't cover a neighbor either
      if (width <= 960) {
        expect(overlaps(words.flatMap((w) => (w.button ? [w.button] : [])))).toEqual([]);
        expect(await template.evaluate((el) => el instanceof HTMLElement && el.inert)).toBe(true);
        // The decorative template has a full-size replacement, including its function keys.
        const strip = page.getByRole('group', { name: 'Keys to press on the PC' });
        await strip.getByRole('button', { name: 'F2–F10', exact: true }).click();
        expect(await strip.locator('button[data-code]').count()).toBe(16);
        for (const key of await strip.locator('button[data-code]').all()) {
          await key.scrollIntoViewIfNeeded();
          expect(
            await key.evaluate((el) => {
              const r = el.getBoundingClientRect();
              return r.width >= 24 && r.height >= 44 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }),
          ).toBe(true);
        }
        await template.scrollIntoViewIfNeeded();
      }
      // every word is whole: inside each scrolling or clipping box around the template, and on screen
      const cut = words.flatMap(({ text }) =>
        clips
          .filter((c) => text.left < c.left - 0.5 || text.right > c.right + 0.5 || text.top < c.top - 0.5 || text.bottom > c.bottom + 0.5)
          .map((c) => `${text.name} in ${c.name}`),
      );
      expect(cut).toEqual([]);
      if (process.env.GM_KEY_TEMPLATE_SHOTS) await template.screenshot({ path: `${process.env.GM_KEY_TEMPLATE_SHOTS}/key-template-${width}-${theme}.png` });
    } finally {
      await context.close();
    }
  },
  120_000,
);

it.each([
  { width: 844, height: 390 },
  { width: 568, height: 320 },
])(
  'can press desk keys while watching the powered-on CRT at $width × $height',
  async (viewport) => {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    try {
      const page = await context.newPage();
      await page.goto(`${inject('appBase')}/#/desk`, { waitUntil: 'commit' });
      await page.getByRole('button', { name: 'Power', exact: true }).tap();
      const crt = page.locator('.desk[data-power="on"] .crt');
      await crt.locator('canvas.crt-text').waitFor();
      const pressed = await crt.evaluateHandle((screen: HTMLElement) => {
        const codes: string[] = [];
        screen.addEventListener('keydown', (event) => codes.push(event.code), true);
        return codes;
      });

      // Start at the monitor once. Coordinate taps cannot scroll a key into view for us.
      await crt.evaluate((el) => el.closest('.monitor')!.scrollIntoView({ block: 'start', behavior: 'instant' }));
      const strip = page.getByRole('group', { name: 'Keys to press on the PC' });
      const visibleBox = async (control: Locator) => {
        const box = (await control.boundingBox())!;
        expect(box, String(control)).toBeTruthy();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        return box;
      };
      const screen = await visibleBox(crt);
      for (const key of [strip.locator('[data-code="ArrowRight"]'), strip.getByRole('button', { name: 'F2–F10' }), strip.locator('[data-code="F10"]')]) {
        const box = await visibleBox(key);
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        expect(await crt.boundingBox()).toEqual(screen);
      }
      expect(await pressed.jsonValue()).toEqual(['ArrowRight', 'F10']);
    } finally {
      await context.close();
    }
  },
  120_000,
);
