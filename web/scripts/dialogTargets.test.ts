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

// The DOS player also opens as the editor Overview's DOS player tab, outside any dialog.
it.each([390, 375, 360])('keeps DOS player selects at least 44px tall on the Overview tab at %d px', async (width) => {
  const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true });
  try {
    await page.setContent(`<main><div class="dp"><div class="dp-main"><label>Menu color <select><option>Yellow</option></select></label></div>
      <div class="dp-preview"><select aria-label="Screen"><option>Main menu</option></select>
      <div class="dp-row dp-move"><label class="dp-mini">Move<select><option>Frame</option></select></label></div></div></div></main>`);
    for (const file of ['shell/editor.css', 'editors/integrator/dosPlayer/playerPanel.css', 'shell/dialogsPhone.css', 'shell/shellTouch.css']) {
      await page.addStyleTag({ content: readFileSync(`src/editor/${file}`, 'utf8') });
    }
    for (const name of ['Menu color', 'Screen', 'Move']) {
      const box = (await page.getByRole('combobox', { name }).boundingBox())!;
      expect.soft(Math.round(box.height), `${name} select height`).toBeGreaterThanOrEqual(44);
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

// Dialogs and achievement toasts opened from home or the desk, before the editor chunk (and its
// shellTouch.css) has loaded: only the stylesheets main.ts and toast.ts import apply. Dialog text
// boxes and menus stay out: at 44px several home and desk dialogs overflow a phone (check:dialogs).
const outsideEditorCss = ['src/editor/shell/editor.css', 'src/editor/shell/dialogsPhone.css', 'src/achievements/toast.css'];
const outsideEditorHtml = `<dialog class="modal" aria-labelledby="h"><header class="modal-head"><h2 id="h">Import history</h2>
    <button class="modal-close" aria-label="Close">×</button></header>
    <div class="buttons"><button class="primary">Done</button></div></dialog>
  <div class="ach-toasts"><div class="ach-toast"><span class="ach-toast-icon">★</span><div class="ach-toast-text">
    <span class="ach-toast-kicker">Achievement unlocked</span><strong>Blank slate</strong>
    <a class="ach-toast-link" href="#/achievements">See all</a></div>
    <button type="button" class="ach-toast-close" aria-label="Dismiss: Blank slate">×</button></div></div>`;

async function outsideEditorPage(theme: 'light' | 'dark', viewport: { width: number; height: number }, touch: boolean) {
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch });
  await page.setContent(`<!doctype html><html data-theme="${theme}"><body>${outsideEditorHtml}</body></html>`);
  for (const file of outsideEditorCss) await page.addStyleTag({ content: readFileSync(file, 'utf8') });
  await page.locator('dialog').evaluate((d: HTMLDialogElement) => d.showModal());
  return page;
}

it.each(['light', 'dark'] as const)('keeps dialog and toast touch targets at least 44px outside the editor at 390px (%s)', async (theme) => {
  const page = await outsideEditorPage(theme, { width: 390, height: 844 }, true);
  try {
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    // The ✕ stays a 30px circle; its hit area must cover a 44px square around its center.
    const missed = await page.locator('.modal-close').evaluate((el) => {
      const r = el.getBoundingClientRect();
      const [cx, cy] = [r.x + r.width / 2, r.y + r.height / 2];
      const misses: string[] = [];
      for (const dx of [-21.5, 0, 21.5])
        for (const dy of [-21.5, 0, 21.5]) {
          const hit = document.elementFromPoint(cx + dx, cy + dy);
          if (!hit || !el.contains(hit)) misses.push(`${dx},${dy}`);
        }
      return misses;
    });
    expect(missed, 'points of the 44px square around the ✕ that miss it').toEqual([]);
    // The dialog's top layer sits over the toast here, so the toast is measured after the dialog closes.
    const measure = async (control: ReturnType<typeof page.getByRole>) => {
      const box = (await control.boundingBox())!; // rounded: layout at DPR 2 lands a hair under whole pixels
      expect.soft(Math.round(box.width), `${String(control)} width`).toBeGreaterThanOrEqual(44);
      expect.soft(Math.round(box.height), `${String(control)} height`).toBeGreaterThanOrEqual(44);
    };
    await measure(page.getByRole('button', { name: 'Done' }));
    await page.locator('dialog').evaluate((d: HTMLDialogElement) => d.close());
    await measure(page.getByRole('button', { name: 'Dismiss: Blank slate' }));
    await measure(page.getByRole('link', { name: 'See all' }));
  } finally {
    await page.close();
  }
});

it('leaves the dialog ✕ and toast controls at their desktop sizes on a mouse at 1440px', async () => {
  const page = await outsideEditorPage('light', { width: 1440, height: 900 }, false);
  try {
    const close = (await page.locator('.modal-close').boundingBox())!;
    expect([Math.round(close.width), Math.round(close.height)]).toEqual([30, 30]); // rounded: the entry animations leave sub-pixel noise
    expect((await page.getByRole('button', { name: 'Done' }).boundingBox())!.height).toBeLessThan(44);
    await page.locator('dialog').evaluate((d: HTMLDialogElement) => d.close());
    expect(Math.round((await page.getByRole('button', { name: 'Dismiss: Blank slate' }).boundingBox())!.height)).toBe(28);
    expect((await page.getByRole('link', { name: 'See all' }).boundingBox())!.height).toBeLessThan(44);
  } finally {
    await page.close();
  }
});

// Touch screens wider than a portrait phone (here a landscape phone, past the ≤430 px rules): the 44 px
// (any-pointer: coarse) blocks for Save your changes first?, Play and record's toolbar and a notice's ×.
// Save first runs both with editor.css (the desk) and without it (the DOS page, no global border-box).
const saveFirstHtml = `<dialog class="desk-overlay save-first" aria-labelledby="sf-title"><div class="sf-box">
    <h2 id="sf-title">Save your changes first?</h2><p>The Character Designer has changes that aren’t saved.</p>
    <label class="sf-label">Save in C:\\GM\\SAMPLE as <input class="sf-name" value="UNTITLED" maxlength="8" aria-label="File name"><span>.CHR</span></label>
    <p class="sf-error" role="alert"></p>
    <div class="sf-buttons"><button class="primary">Save</button><button>Don’t save</button><button>Keep designing</button></div>
  </div></dialog>`;
it.each([
  { id: 'Save first on the DOS page', css: ['src/retro/saveFirst.css'], html: saveFirstHtml, targets: ['button', 'textbox'], width: false },
  {
    id: 'Save first on the desk',
    css: ['src/editor/shell/editor.css', 'src/retro/saveFirst.css'],
    html: saveFirstHtml,
    targets: ['button', 'textbox'],
    width: false,
  },
  {
    id: 'Play and record',
    css: ['src/editor/shell/editor.css', 'src/editor/widgets/playScene.css'],
    html: `<dialog class="modal ps" aria-labelledby="ps-title"><header class="modal-head"><h2 id="ps-title">Play and record LEVEL1</h2></header>
      <div class="stack"><p class="hint">Reach an exit.</p><div class="player-host ps-host"></div><p class="meta" role="status"></p>
      <div class="toolbar"><button type="button" class="primary">✓ Keep this play for the walkthrough</button>
      <button type="button">↺ Try again</button><button type="button">■ Done</button></div></div></dialog>`,
    targets: ['button'],
    width: false,
  },
  {
    id: 'a notice ×',
    css: ['src/editor/shell/editor.css'],
    html: `<div class="toasts"><div class="toast info"><span aria-hidden="true">Saved LEVEL1.MAP</span>
      <button class="toast-close" aria-label="Dismiss" title="Dismiss">×</button></div></div>`,
    targets: ['button'],
    width: true,
  },
])('keeps $id touch targets at least 44px on a landscape phone', async ({ css, html, targets, width }) => {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  try {
    await page.setContent(`<!doctype html><html lang="en"><body>${html}</body></html>`);
    for (const file of css) await page.addStyleTag({ content: readFileSync(file, 'utf8') });
    expect(await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches)).toBe(true);
    if (await page.locator('dialog').count()) await page.locator('dialog').evaluate((d: HTMLDialogElement) => d.showModal());
    for (const role of targets as ('button' | 'textbox')[]) {
      for (const control of await page.getByRole(role).all()) {
        const box = (await control.boundingBox())!; // rounded: layout at DPR 2 lands a hair under whole pixels
        const name = (await control.getAttribute('aria-label')) ?? (await control.textContent());
        expect.soft(Math.round(box.height), `${name} height`).toBeGreaterThanOrEqual(44);
        if (width) expect.soft(Math.round(box.width), `${name} width`).toBeGreaterThanOrEqual(44);
        if (role === 'textbox') {
          const fit = await control.evaluate((el) => el.scrollWidth - el.clientWidth);
          expect.soft(fit, 'UNTITLED overflows the File name field').toBeLessThanOrEqual(0);
        }
      }
    }
  } finally {
    await page.close();
  }
});
