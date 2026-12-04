// A tour closed partway puts the visitor back where they were, even when a press it made moved the
// address; a recording closed partway still saves its chapter, numbered in the whole tour's order.
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';

let browser: Browser;
let script: string;

beforeAll(async () => {
  const bundle = await build({
    stdin: {
      contents: `import { Tour } from './tourEngine';
        import { homeChapter } from './chapters/home';
        import { libraryChapter } from './chapters/library';
        export function start() {
          const chapter = { ...homeChapter, keep: undefined, steps: [
            { id: 'pick', action: 'press', click: true, target: { css: '.pick' }, say: 'Pick a game.' },
            { id: 'look', action: 'say', say: 'There it is.' },
          ] };
          return new Tour([chapter]).start();
        }
        export function record() {
          // a whole tour plays copies of its chapters (tourStart.ts leaves out page-only steps)
          const copy = (c) => ({ ...c, keep: undefined, steps: [{ id: c.id + '-one', action: 'say', say: 'Recording ' + c.id + '.' }] });
          return new Tour([copy(homeChapter), copy(libraryChapter)], { record: true }).start();
        }`,
      resolveDir: 'src/tour',
    },
    define: { 'import.meta.url': 'location.href', 'import.meta.env.DEV': 'false' },
    loader: { '.css': 'empty' },
    bundle: true,
    write: false,
    globalName: 'fixture',
  });
  script = bundle.outputFiles[0].text;
  browser = await chromium.launch();
});
afterAll(async () => browser?.close());

it('goes back to the starting address when Esc closes it after a press moved the page', async () => {
  const page = await browser.newPage();
  try {
    await page.route('http://localhost/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<div class="lib-cats"><button role="tab">Sandbox</button></div>
          <button class="tour-btn">?</button>
          <button class="pick" onclick="history.replaceState(null, '', '#/game/cd:teddy')">Teddy</button>`,
      }),
    );
    await page.goto('http://localhost/#/');
    await page.addScriptTag({ content: script });
    await page.evaluate('fixture.start()');
    await page.locator('.tour-pause').click();
    await page.locator('.tour-caption').filter({ hasText: 'Pick a game.' }).waitFor();
    await page.locator('.tour-next').click();
    await page.locator('.tour-caption').filter({ hasText: 'There it is.' }).waitFor();
    expect(await page.evaluate(() => location.hash)).toBe('#/game/cd:teddy');
    await page.keyboard.press('Escape');
    await page.locator('.tour-bar').waitFor({ state: 'detached' });
    expect(await page.evaluate(() => location.hash)).toBe('#/');
  } finally {
    await page.close();
  }
}, 20000);

it('saves the chapter recorded so far, numbered in the whole tour, when Esc closes a recording', async () => {
  const page = await browser.newPage();
  try {
    await page.route('http://localhost/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<div class="lib-cats"><button role="tab">Sandbox</button></div>' }),
    );
    await page.goto('http://localhost/#/');
    // the tab share the browser would ask for, stood in for by a canvas; saved files are noted, not downloaded
    await page.evaluate(() => {
      const w = window as unknown as { saved: string[] };
      w.saved = [];
      navigator.mediaDevices.getDisplayMedia = () => {
        const c = document.createElement('canvas');
        const g = c.getContext('2d')!;
        setInterval(() => g.fillRect(0, 0, 10, 10), 50);
        return Promise.resolve(c.captureStream(10));
      };
      HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (this.download) w.saved.push(this.download);
      };
    });
    await page.addScriptTag({ content: script });
    await page.evaluate('void fixture.record()');
    await page.locator('.tour-card button').click();
    await page.locator('.tour-caption').filter({ hasText: 'Recording home.' }).waitFor({ timeout: 15000 });
    await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
    await page.locator('.tour-bar').waitFor({ state: 'detached' });
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { saved: string[] }).saved))
      .toEqual([expect.stringMatching(/^game-maker-tour-01-home\.(webm|mp4)$/)]);
  } finally {
    await page.close();
  }
}, 30000);
