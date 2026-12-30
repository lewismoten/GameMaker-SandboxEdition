// The desk's small controls on a phone (touch): each one's hit area reaches 44px tall, and 44px
// wide where its neighbors leave room. Turbo and Reset, and the monitor's chin buttons, sit closer
// than 44px apart, so there each hit area must reach its neighbor's. The eject buttons get a 44px square.
// The drawn art keeps its size.
import type { Browser } from 'playwright-core';
import { aroundAll, expect, inject, it } from 'vitest';
import { assertTheme, forceTheme } from './forceTheme';
import { launch } from './perfLib';

let browser: Browser;
aroundAll(async (runSuite) => {
  browser = await launch();
  try {
    await runSuite();
  } finally {
    await browser.close();
  }
}, 120_000);

/** Rows of neighboring controls, left to right: the case strip under the PC, the monitor's chin. */
const rows = [
  ['button.mhz', '.case button.case-btn.round:not(.reset)', '.case button.reset', '.case button.case-btn.power'],
  ['.desk-capture .cap-btn:not(.cap-rec)', '.desk-capture .cap-rec', '.monitor button.enlarge'],
  ['button.toy-whistle'],
];

/** In the page: the points of each control's expected hit area that land on something else. */
function misses(rows: string[][]) {
  const out: string[] = [];
  const at = (el: Element, x: number, y: number, name: string) => {
    const hit = document.elementFromPoint(x, y);
    if (!hit || !el.contains(hit)) out.push(`${name} @${Math.round(x)},${Math.round(y)} → ${hit ? hit.className || hit.tagName : 'nothing'}`);
  };
  for (const row of rows) {
    const els = row.map((sel) => document.querySelector(sel)!);
    els[0].scrollIntoView({ block: 'center', behavior: 'instant' });
    const boxes = els.map((el) => el.getBoundingClientRect());
    boxes.forEach((r, i) => {
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      const half = Math.max(21.5, r.width / 2 - 0.5);
      // 44px wide (or the drawing's width), but only up to 1px short of the middle of the gap to a neighbor
      // the chin row's left end stops 2px out: past it, the degauss plate shows
      const start = row[0].includes('cap-btn') ? r.left - 2 : x - half;
      const left = i ? Math.max(x - half, (boxes[i - 1].right + r.left) / 2 + 1) : start;
      const right = i < boxes.length - 1 ? Math.min(x + half, (r.right + boxes[i + 1].left) / 2 - 1) : x + half;
      for (const px of [left, x, right]) for (const dy of [-21.5, 0, 21.5]) at(els[i], px, y + dy, row[i]);
    });
  }
  // The modem's speed button grows up from its bottom edge, leaving the dial below it.
  const speed = document.querySelector('button.modem-speed')!;
  speed.scrollIntoView({ block: 'center', behavior: 'instant' });
  const s = speed.getBoundingClientRect();
  for (const x of [s.left + 1, s.left + s.width / 2, s.right - 1]) for (const y of [s.bottom - 1, s.bottom - 22, s.bottom - 43]) at(speed, x, y, 'modem speed');
  // The eject buttons take a 44px square across their drawing, reaching further down than up (clear of
  // Reset and Power above the drives): from its center, each 44px-wide column runs at least 43px tall.
  for (const sel of ['.eject-btn.wide', '.drive.fdd .eject-btn.flat']) {
    const btn = document.querySelector(sel)!;
    btn.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = btn.getBoundingClientRect();
    const cy = r.top + r.height / 2;
    for (const x of [r.left + r.width / 2 - 21, r.left + r.width / 2, r.left + r.width / 2 + 21]) {
      const run = (dy: number) => {
        let d = 0;
        while (d < 50 && btn.contains(document.elementFromPoint(x, cy + dy * (d + 1)))) d++;
        return d;
      };
      if (!btn.contains(document.elementFromPoint(x, cy)) || run(-1) + run(1) + 1 < 43) out.push(`${sel} @${Math.round(x)}: ${run(-1) + run(1) + 1}px tall`);
    }
  }
  return out;
}

it.each([390, 375, 360].flatMap((width) => (['light', 'dark'] as const).map((theme) => ({ width, theme }))))(
  'gives the desk controls 44px touch hit areas at $width px ($theme)',
  async ({ width, theme }) => {
    const height = { 390: 844, 375: 812, 360: 740 }[width]!;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    try {
      await forceTheme(context, theme);
      const page = await context.newPage();
      await page.goto(`${inject('appBase')}/#/desk`, { waitUntil: 'commit' });
      await page.locator('.desk-capture .cap-rec').waitFor({ timeout: 60_000 });
      await assertTheme(page, theme);
      expect(await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches)).toBe(true);
      // the board may still be settling: measure once two reads agree
      let last = '';
      await expect
        .poll(async () => {
          const now = JSON.stringify(await page.evaluate(misses, rows));
          const same = now === last;
          last = now;
          return same;
        })
        .toBe(true);
      expect(JSON.parse(last)).toEqual([]);
    } finally {
      await context.close();
    }
  },
  120_000,
);

it('keeps the desk controls at their drawn sizes on a mouse at 1440px', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(`${inject('appBase')}/#/desk`, { waitUntil: 'commit' });
    await page.locator('.desk-capture .cap-rec').waitFor({ timeout: 60_000 });
    // the pseudo-element hit areas are a touch rule only: the Turbo button's stays at its mouse size
    const hit = await page
      .locator('.case button.case-btn.round')
      .first()
      .evaluate((el) => getComputedStyle(el, '::before').top);
    expect(hit).toBe('-2px');
  } finally {
    await context.close();
  }
}, 120_000);

it('keeps both front corners of the tilted keyboard visible and hittable at 844×390', async () => {
  const viewport = { width: 844, height: 390 };
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto(`${inject('appBase')}/#/desk`, { waitUntil: 'commit' });
    const board = page.locator('.kb-tray .keyboard');
    await board.scrollIntoViewIfNeeded();
    for (const [code, label] of [
      ['ControlLeft', 'Ctrl'],
      ['NumpadEnter', 'Ent'],
    ]) {
      const key = board.locator(`.key[data-code="${code}"]`);
      const measured = await key.evaluate((el) => {
        const onScreen = (r: DOMRect) => r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
        const cap = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return {
          label: range.toString(),
          capVisible: onScreen(cap),
          labelVisible: onScreen(range.getBoundingClientRect()),
          centerHitsKey: el.contains(document.elementFromPoint(cap.x + cap.width / 2, cap.y + cap.height / 2)),
        };
      });
      expect.soft(measured, code).toEqual({ label, capVisible: true, labelVisible: true, centerHitsKey: true });
    }
  } finally {
    await context.close();
  }
}, 120_000);
