// The registration card's Register now and Apply buttons in Chromium, against a stub desk: what
// each kind of apply result announces, which box it marks, a double press while saving, and a
// save that finishes after the card was taken away or the panel disposed.
import { build } from 'esbuild';
import { chromium, type Page } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';

let script: string;
let browser: Awaited<ReturnType<typeof chromium.launch>>;
beforeAll(async () => {
  const out = await build({ entryPoints: ['src/retro/gmReg/regCardPanel.ts'], bundle: true, write: false, format: 'iife', globalName: 'regCard' });
  script = out.outputFiles[0].text;
  browser = await chromium.launch();
});
afterAll(() => browser?.close());

/** The card on a bare page; `result` is what the stub desk's apply gives (held open until release() when `hold`). */
async function card(result: unknown, hold = false): Promise<Page> {
  const page = await browser.newPage();
  await page.setContent('<main><button id="screen">screen</button><button id="other">other</button></main>');
  await page.addScriptTag({ content: script });
  await page.evaluate(
    ({ result, hold }) => {
      const w = window as unknown as Record<string, unknown>;
      const said: string[] = [];
      const applies: string[][] = [];
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      const desk = {
        ask: { kind: 'unregistered' },
        serial: 0,
        async apply(name: string, number: string) {
          applies.push([name, number]);
          if (hold) await held;
          return result;
        },
      };
      const panel = (w.regCard as { cardPanel: (h: unknown) => { el: HTMLElement; dispose(): void } }).cardPanel({
        desk: () => desk,
        say: (t: string) => said.push(t),
        close: () => {},
        toManual: () => {},
        focusScreen: () => document.getElementById('screen')!.focus(),
      });
      panel.el.hidden = false;
      document.querySelector('main')!.append(panel.el);
      document.querySelector<HTMLDetailsElement>('.rs-byhand')!.open = true;
      Object.assign(w, { said, applies, release, panel });
    },
    { result, hold },
  );
  await page.fill('#rs-key-name', 'Teddy');
  await page.fill('#rs-number', '123');
  return page;
}

const state = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { said: string[]; applies: string[][] };
    return {
      said: w.said,
      applies: w.applies.length,
      focus: document.activeElement?.id,
      nameInvalid: document.getElementById('rs-key-name')!.getAttribute('aria-invalid'),
      numberInvalid: document.getElementById('rs-number')!.getAttribute('aria-invalid'),
      msg: document.getElementById('rs-key-msg')!.textContent,
    };
  });

it('announces registered and gives the keyboard back when the save is for this visit only', async () => {
  const page = await card({ warning: "Couldn't save registration; this visit only." });
  try {
    await page.click('.rs-byhand button[type=submit]');
    await expect
      .poll(() => state(page))
      .toMatchObject({
        said: ["Game-Maker is registered to Teddy. Couldn't save registration; this visit only."],
        focus: 'screen',
        nameInvalid: 'false',
        numberInvalid: 'false',
        msg: '',
      });
  } finally {
    await page.close();
  }
});

it('marks and focuses the name box only when the card refused the name', async () => {
  const page = await card({ error: 'Write your name on the card first.', field: 'name' });
  try {
    await page.click('.rs-byhand button[type=submit]');
    await expect
      .poll(() => state(page))
      .toMatchObject({ said: [], focus: 'rs-key-name', nameInvalid: 'true', numberInvalid: 'false', msg: 'Write your name on the card first.' });
  } finally {
    await page.close();
  }
});

it('marks neither box when the write failed', async () => {
  const page = await card({ error: "Couldn't save registration; nothing changed." });
  try {
    await page.click('.rs-byhand button[type=submit]');
    await expect
      .poll(() => state(page))
      .toMatchObject({ said: [], nameInvalid: 'false', numberInvalid: 'false', msg: "Couldn't save registration; nothing changed." });
    expect((await state(page)).focus).not.toBe('rs-key-name');
  } finally {
    await page.close();
  }
});

it('applies once on a double press while the save is pending', async () => {
  const page = await card(undefined, true);
  try {
    const apply = page.locator('.rs-byhand button[type=submit]');
    await apply.click();
    await expect(apply.getAttribute('aria-disabled')).resolves.toBe('true');
    await apply.click({ force: true }); // a person can still press it; Playwright waits for aria-disabled otherwise
    await page.press('#rs-number', 'Enter');
    await page.evaluate(() => (window as unknown as { release: () => void }).release());
    await expect.poll(() => state(page)).toMatchObject({ said: ['Game-Maker is registered to Teddy.'], applies: 1, focus: 'screen' });
    await expect(apply.getAttribute('aria-disabled')).resolves.toBeNull();
  } finally {
    await page.close();
  }
});

/** Presses Apply on a held save, moves focus elsewhere, runs `meanwhile`, then lets the save finish. */
async function lateSave(page: Page, meanwhile: () => Promise<void>) {
  await page.click('.rs-byhand button[type=submit]');
  await expect.poll(() => state(page)).toMatchObject({ applies: 1 });
  await meanwhile();
  await page.focus('#other');
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  // the save's finally clears aria-disabled; the rest of its continuation is promise-only, so one macrotask drains it
  await expect.poll(() => page.locator('.rs-byhand button[type=submit]').getAttribute('aria-disabled'), { interval: 5 }).toBeNull();
  await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
}

it('says nothing and leaves focus alone when the card was taken away before the save finished', async () => {
  const page = await card({ gone: true }, true);
  try {
    await lateSave(page, async () => {});
    expect(await state(page)).toMatchObject({ said: [], applies: 1, focus: 'other', msg: '' });
  } finally {
    await page.close();
  }
});

it('says nothing and leaves focus alone when the panel was disposed before the save finished', async () => {
  const page = await card(undefined, true);
  try {
    await lateSave(page, () => page.evaluate(() => (window as unknown as { panel: { dispose(): void } }).panel.dispose()));
    expect(await state(page)).toMatchObject({ said: [], applies: 1, focus: 'other', msg: '' });
  } finally {
    await page.close();
  }
});

it('Register now on a this-visit-only save announces registered too', async () => {
  const page = await card({ warning: "Couldn't save registration; this visit only." });
  try {
    await page.fill('#rs-name', 'Teddy');
    await page.click('.rs-postcard button[type=submit]');
    await page.getByRole('button', { name: 'Skip ahead' }).click();
    await page.getByRole('button', { name: 'Register now' }).click();
    await expect
      .poll(() => state(page))
      .toMatchObject({ said: expect.arrayContaining(["Game-Maker is registered to Teddy. Couldn't save registration; this visit only."]), focus: 'screen' });
    expect(await page.locator('#rs-reply-msg').textContent()).toBe('');
  } finally {
    await page.close();
  }
});
