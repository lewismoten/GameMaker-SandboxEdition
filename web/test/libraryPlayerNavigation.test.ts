// Follow the Library and standalone player routes from the keyboard and pointer accessibility sweep.
import { chromium, type Locator, type Page } from 'playwright-core';
import { expect, inject, it, vi } from 'vitest';
import { assertTheme, forceTheme } from '../scripts/forceTheme';

// Each navigation case launches Chromium and loads the Library or player before checking its controls.
vi.setConfig({ testTimeout: 30_000 });

declare const axe: typeof import('axe-core');

async function tabTo(page: Page, target: Locator, key: 'Tab' | 'Shift+Tab') {
  const focused = () => target.evaluate((el) => el === document.activeElement);
  for (let n = 0; n < 20 && !(await focused()); n++) await page.keyboard.press(key);
  return focused();
}

it.each([
  [1440, 900, 'light'],
  [1440, 900, 'dark'],
  [390, 844, 'light'],
  [390, 844, 'dark'],
] as const)(
  'opens the TV and the Programmer’s Guide independently at %i × %i (%s)',
  async (width, height, theme) => {
    const browser = await chromium.launch();
    try {
      const phone = width === 390;
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, colorScheme: theme === 'light' ? 'dark' : 'light' });
      await forceTheme(context, theme);
      const page = await context.newPage();
      await page.goto(`${inject('appBase')}/#/library`);
      await page.locator('.lib-spine-btn').first().waitFor({ state: 'attached' });
      await assertTheme(page, theme);
      await page.addScriptTag({ path: '../node_modules/axe-core/axe.min.js' });
      const violations = await page.evaluate(async () => {
        const result = await axe.run('.lib-room', { runOnly: ['target-size'] });
        return result.violations.flatMap((v) => v.nodes.map((n) => n.target));
      });
      expect(violations).toEqual([]);

      const tv = page.getByRole('button', { name: 'TV: videos and walkthroughs' });
      if (phone) {
        const controls = page.locator('.lib-room .lib-obj');
        for (const control of await controls.all()) {
          const bounds = await control.boundingBox();
          expect(bounds, (await control.getAttribute('aria-label')) ?? undefined).not.toBeNull();
          expect(bounds!.width).toBeGreaterThanOrEqual(24);
          expect(bounds!.height).toBeGreaterThanOrEqual(24);
        }
      }
      if (phone) await tv.tap();
      else await tv.locator('rect[fill="url(#av-glow)"]').click();
      const videos = page.getByRole('dialog', { name: 'TV: videos and walkthroughs' });
      await videos.waitFor();
      await page.keyboard.press('Escape');
      await videos.waitFor({ state: 'hidden' });
      expect(await tv.evaluate((el) => document.activeElement === el)).toBe(true);

      if (phone) {
        await page.getByRole('button', { name: /The stacks: open the shelf/ }).tap();
        const cards = page.getByRole('dialog').locator('.lib-card');
        expect(await cards.count()).toBeGreaterThan(0);
        for (const control of await cards.all()) {
          const bounds = await control.boundingBox();
          expect(bounds).not.toBeNull();
          expect(bounds!.width).toBeGreaterThanOrEqual(24);
          expect(bounds!.height).toBeGreaterThanOrEqual(24);
        }
        await page
          .getByRole('dialog')
          .getByRole('link', { name: /Programmer’s Guide/ })
          .tap();
      } else {
        const spine = page.locator('.lib-spine-btn[href="#/programmers-guide"]');
        const obscuredPoints = await spine.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const misses = [];
          for (const x of [r.left + 2, r.left + r.width / 2, r.right - 2])
            for (const y of [r.top + 2, r.top + r.height / 2, r.bottom - 2]) if (!el.contains(document.elementFromPoint(x, y))) misses.push({ x, y });
          return misses;
        });
        expect(obscuredPoints).toEqual([]);
        // Click the formerly intercepted edge, even if another element covers it.
        const bounds = (await spine.boundingBox())!;
        await page.mouse.click(bounds.x + 2, bounds.y + bounds.height / 2);
      }
      await page.waitForURL('**/#/programmers-guide');
      await page.getByRole('heading', { name: /Programmer’s Guide/, level: 1 }).waitFor();
    } finally {
      await browser.close();
    }
  },
  60_000,
);

it('keeps focus and the same Guide spine when the room shrinks', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    await page.goto(`${inject('appBase')}/#/library`);
    const guide = page.locator('.lib-spine-btn[href="#/programmers-guide"]');
    await guide.focus();
    const node = await guide.elementHandle();
    await page.setViewportSize({ width: 800, height: 768 });
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await guide.evaluate((el, original) => el === original, node)).toBe(true);
    expect(await guide.evaluate((el) => document.activeElement === el)).toBe(true);
  } finally {
    await browser.close();
  }
});

it('opens Notebook by pointer after resize moves keyboard focus from More to The stacks', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 400 } });
    await page.goto(`${inject('appBase')}/#/library?by=type&only=guide`);
    const more = page.getByRole('button', { name: /More on this shelf/ });
    await more.waitFor();
    expect(await tabTo(page, more, 'Tab')).toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.lib-o-stacks:focus-visible').waitFor();

    const label = await page.getByText('Notebook', { exact: true }).boundingBox();
    expect(label).not.toBeNull();
    await page.mouse.click(label!.x + label!.width / 2, label!.y + label!.height / 2);
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    expect(await dialog.getByRole('heading').first().innerText()).toBe('Notebook: ratings and notes');
  } finally {
    await browser.close();
  }
});

it('keeps a single Notebook dialog when the shelves finish loading after a click', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    let releaseCatalog!: () => void;
    const holdCatalog = new Promise<void>((resolve) => (releaseCatalog = resolve));
    await page.route('**/games/index.json', async (route) => {
      await holdCatalog;
      await route.continue();
    });
    await page.goto(`${inject('appBase')}/#/library`);
    const notebook = page.getByRole('button', { name: /Composition notebook/ });
    await notebook.click();
    // A second native modal makes the first inert, so count the open elements in the DOM.
    const dialogs = page.locator('dialog[open]').filter({ has: page.getByText('Notebook: ratings and notes', { exact: true }) });
    await dialogs.waitFor();
    const spines = page.locator('.lib-spine-btn');
    expect(await spines.count()).toBe(0);
    releaseCatalog();
    await spines.first().waitFor({ state: 'attached' });
    expect(await dialogs.count()).toBe(1);
    await page.keyboard.press('Escape');
    await dialogs.waitFor({ state: 'detached' });
    expect(await notebook.evaluate((el) => el === document.activeElement)).toBe(true);

    await notebook.click();
    await dialogs.waitFor();
    await page.reload();
    await dialogs.waitFor();
    expect(await dialogs.count()).toBe(1);
  } finally {
    await browser.close();
  }
});

it.each(['light', 'dark'] as const)('keeps Joe’s whole name tag visible on phones (%s)', async (theme) => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 320, height: 568 } });
    await forceTheme(context, theme);
    const page = await context.newPage();
    await page.goto(`${inject('appBase')}/#/library`);
    const tag = page.locator('.lib-o-joe .lib-tag');
    await tag.waitFor();
    await assertTheme(page, theme);
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      const visibleFraction = await tag.evaluate(
        (el) =>
          new Promise<number>((resolve) => {
            const observer = new IntersectionObserver(([entry]) => {
              observer.disconnect();
              resolve(entry.intersectionRatio);
            });
            observer.observe(el);
          }),
      );
      expect(visibleFraction, `Joe's name tag at ${viewport.width} × ${viewport.height}`).toBe(1);
    }
  } finally {
    await browser.close();
  }
});

it.each([
  { width: 1024, height: 768, target: 'BBS ad' },
  { width: 320, height: 568, target: 'The stacks: open the shelf in a list' },
])(
  'returns focus to "$target" after resizing to $width × $height with the reader open',
  async ({ width, height, target }) => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 400 } });
      await page.goto(`${inject('appBase')}/#/library`);
      const ad = page.locator('.lib-spine-btn[aria-label="BBS ad"]');
      await ad.focus();
      await page.keyboard.press('Enter');
      const reader = page.getByRole('dialog');
      await reader.waitFor();
      await page.setViewportSize({ width, height });
      expect(await ad.isVisible()).toBe(target === 'BBS ad');
      expect(await reader.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await reader.waitFor({ state: 'hidden' });
      const control = page.getByRole('button', { name: target, exact: true });
      expect(await control.isVisible()).toBe(true);
      expect(await control.evaluate((el) => el === document.activeElement)).toBe(true);
    } finally {
      await browser.close();
    }
  },
  30_000,
);

it.each(['light', 'dark'] as const)('keeps the Guide and notebook hit areas separate in a short room (%s)', async (theme) => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 900, height: 400 } });
    await forceTheme(context, theme);
    const page = await context.newPage();
    await page.goto(`${inject('appBase')}/#/library`);
    const notebook = page.getByRole('button', { name: 'Composition notebook: ratings and notes of your imported games' });
    await page.locator('.lib-spine-btn:visible').first().waitFor();
    const overlap = await notebook.evaluate((el) => {
      const parts = [el, ...el.querySelectorAll('svg, .lib-tag')];
      return parts.some((part) => {
        const n = part.getBoundingClientRect();
        return [...document.querySelectorAll('.lib-spine-btn')].some((spine) => {
          const s = spine.getBoundingClientRect();
          return n.left < s.right && n.right > s.left && n.top < s.bottom && n.bottom > s.top;
        });
      });
    });
    // The notebook's label/icon never overlap a shelf spine's click target in a short room (Q560).
    expect(overlap).toBe(false);
  } finally {
    await browser.close();
  }
});

it.each(['normal', 'skip Play', 'skip Bypass setup'] as const)(
  'keeps arrow navigation in the First Steps speed picker until the player activates Play (%s)',
  async (tabOrder) => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.goto(`${inject('appBase')}/play.html?game=first-steps`);
      const picker = page.getByRole('combobox', { name: 'Run like a' });
      const play = page.getByRole('button', { name: /Play First Steps/ });
      await picker.waitFor();
      const focused = () => picker.evaluate((el) => el === document.activeElement);
      for (let n = 0; n < 20 && !(await focused()); n++) await page.keyboard.press('Tab');
      expect(await focused()).toBe(true);
      expect(await picker.inputValue()).toBe('today');
      for (const [key, preset] of [
        ['ArrowDown', '486'],
        ['ArrowDown', '386'],
        ['ArrowDown', '286'],
        ['ArrowUp', '386'],
      ]) {
        await page.keyboard.press(key);
        expect(await picker.inputValue()).toBe(preset);
        expect(await focused()).toBe(true);
        expect(await play.isVisible()).toBe(true);
      }
      if (tabOrder === 'skip Play') await play.evaluate((el) => (el.tabIndex = -1));
      // Start at the selected speed preset; Play must be reachable without assigning focus.
      expect(await tabTo(page, play, 'Shift+Tab')).toBe(tabOrder !== 'skip Play');
      if (tabOrder === 'skip Play') return;
      await page.keyboard.press('Enter');

      const setup = page.getByRole('dialog', { name: 'Video and audio setup' });
      await setup.waitFor();
      expect(await setup.getByRole('button', { name: 'Save settings' }).evaluate((el) => el === document.activeElement)).toBe(true);
      const bypass = setup.getByRole('button', { name: 'Bypass setup' });
      if (tabOrder === 'skip Bypass setup') await bypass.evaluate((el) => (el.tabIndex = -1));
      // The dialog initially focuses Save settings, immediately after Bypass setup.
      expect(await tabTo(page, bypass, 'Shift+Tab')).toBe(tabOrder !== 'skip Bypass setup');
      if (tabOrder === 'skip Bypass setup') return;
      await page.keyboard.press('Enter');
      expect(await page.getByRole('application', { name: 'First Steps screen' }).evaluate((el) => el === document.activeElement)).toBe(true);
    } finally {
      await browser.close();
    }
  },
  60_000,
);
