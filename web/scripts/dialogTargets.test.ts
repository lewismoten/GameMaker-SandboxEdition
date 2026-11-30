// Render the actual dialog styles to guard minimum pointer targets without a catalog load.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { Browser } from 'playwright-core';
import { launch } from './perfLib';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 }); // a browser launch is slow on a busy machine
let browser: Browser;
beforeAll(async () => {
  browser = await launch();
});
afterAll(async () => {
  await browser?.close();
});

for (const fixture of [
  { id: 'save-info', file: 'src/saves/savesPanel.css', html: '<button class="sv-tip" aria-label="About the high scores">i</button>', target: '.sv-tip' },
]) {
  it(`${fixture.id} offers a 24px hit target`, async () => {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    try {
      await page.setContent(`<dialog class="modal" aria-label="Target fixture">${fixture.html}</dialog>`);
      await page.addStyleTag({ content: readFileSync('src/editor/shell/editor.css', 'utf8') + readFileSync(fixture.file, 'utf8') });
      await page.locator('dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
      const rect = await page.locator(fixture.target).boundingBox();
      expect(rect!.width).toBeGreaterThanOrEqual(24);
      expect(rect!.height).toBeGreaterThanOrEqual(24);
    } finally {
      await page.close();
    }
  });
}

it('keeps DOS player touch targets at least 44px in both dimensions in landscape', async () => {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  try {
    const directions = ['left', 'up', 'down', 'right'];
    await page.setContent(`<dialog class="modal" open><div class="dp">
      <div class="dp-presets"><button>Preset</button></div>
      <div class="dp-preview"><div class="dp-row dp-move">
        <label class="dp-mini">Move<select><option>Frame</option></select></label>
        <div class="dp-row">${directions.map((d) => `<button class="dp-arrow" aria-label="Move ${d}">${d}</button>`).join('')}</div>
      </div></div>
    </div></dialog>`);
    for (const file of ['shell/editor.css', 'editors/integrator/dosPlayer/playerPanel.css', 'shell/dialogsPhone.css']) {
      await page.addStyleTag({ content: readFileSync(`src/editor/${file}`, 'utf8') });
    }
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    for (const control of [
      page.getByRole('button', { name: 'Preset' }),
      ...directions.map((d) => page.getByRole('button', { name: `Move ${d}` })),
      page.getByRole('combobox', { name: 'Move' }),
    ]) {
      const { width, height, minHeight } = await control.evaluate((el) => {
        const { width, height } = el.getBoundingClientRect();
        return { width, height, minHeight: parseFloat(getComputedStyle(el).minHeight) };
      });
      expect.soft(width, `${String(control)} width`).toBeGreaterThanOrEqual(44);
      expect.soft(height, `${String(control)} height`).toBeGreaterThanOrEqual(44);
      expect.soft(minHeight, `${String(control)} min-height`).toBeGreaterThanOrEqual(44);
    }
  } finally {
    await page.close();
  }
});

it.each([
  { width: 320, height: 568 },
  { width: 568, height: 320 },
])('sizes Getting started dialog touch targets at $width × $height', async (viewport) => {
  const page = await browser.newPage({ viewport, hasTouch: true });
  try {
    await page.setContent(
      '<dialog class="modal"><div class="home-start-dialog"><ul><li><button class="link-btn">AI setup</button></li></ul><p class="meta"><a href="#/help">Read the Guide →</a></p></div></dialog>',
    );
    for (const file of ['editor.css', 'dialogsPhone.css', 'home.css']) {
      await page.addStyleTag({ content: readFileSync(`src/editor/shell/${file}`, 'utf8') });
    }
    await page.locator('dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
    const button = await page.getByRole('button').boundingBox();
    expect.soft(button!.height).toBeGreaterThanOrEqual(44);
    expect.soft(button!.width).toBeGreaterThanOrEqual(44);
    expect.soft((await page.getByRole('link').boundingBox())!.height).toBeGreaterThanOrEqual(24);
  } finally {
    await page.close();
  }
});

it.each([320, 390, 1440].flatMap((width) => (['light', 'dark'] as const).map((theme) => ({ width, theme }))))(
  'sizes the populated track picker at $width px in $theme',
  async ({ width, theme }) => {
    const touch = width < 600;
    const page = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 844 }, hasTouch: touch });
    try {
      await page.setContent(`<html lang="en" data-theme="${theme}"><head><title>Track picker</title></head><body>
        <dialog class="modal" aria-labelledby="picker-title">
          <header class="modal-head"><h2 id="picker-title">Add a track from another song</h2><button class="modal-close" aria-label="Close">×</button></header>
          <div class="stack mus-acc">
            <p class="hint">Pick a track to add to this song with its notes and instrument. The other song stays as it is.</p>
            <label class="field"><span>Song</span><select><option>SONG.CMF</option></select></label>
            <div class="mus-pick-tracks" role="group" aria-label="Its tracks">
              <button type="button">1. Piano · 12 notes</button><button type="button">2. Flute · 8 notes</button><button type="button">3. Bass · 16 notes</button>
            </div>
            <div class="buttons"><button type="button">Cancel</button></div>
          </div>
        </dialog></body></html>`);
      for (const file of ['shell/editor.css', 'editors/music/music.css', 'shell/dialogsPhone.css', 'shell/shellTouch.css']) {
        await page.addStyleTag({ content: readFileSync(`src/editor/${file}`, 'utf8') });
      }
      await page.locator('dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
      expect(await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches)).toBe(touch);
      for (const button of await page.locator('.mus-pick-tracks button').all()) {
        const rect = await button.boundingBox();
        expect.soft(rect!.height).toBeGreaterThanOrEqual(touch ? 44 : 28);
        expect.soft(rect!.width).toBeGreaterThanOrEqual(44);
      }
      const fit = await page.locator('dialog').evaluate((dialog) => {
        const rect = dialog.getBoundingClientRect();
        return {
          inView: rect.top >= 0 && rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
          scrollX: dialog.scrollWidth - dialog.clientWidth,
          scrollY: dialog.scrollHeight - dialog.clientHeight,
          pageScrollX: document.documentElement.scrollWidth - innerWidth,
        };
      });
      expect(fit).toEqual({ inView: true, scrollX: 0, scrollY: 0, pageScrollX: 0 });
      await page.addScriptTag({ content: readFileSync('../node_modules/axe-core/axe.min.js', 'utf8') });
      const violations = await page.evaluate(async () => {
        // @ts-expect-error axe is injected above
        const result = await axe.run(document.querySelector('dialog'));
        return result.violations.map((v: { id: string }) => v.id);
      });
      expect(violations).toEqual([]);
    } finally {
      await page.close();
    }
  },
);
