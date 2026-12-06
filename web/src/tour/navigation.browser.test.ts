// Drive the tour controls over the actual BBS steps with the desk in each call state.
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { bbsChapter } from './chapters/bbs';
import { captionOf } from './steps';

let browser: Browser;
let script: string;

beforeAll(async () => {
  const bundle = await build({
    stdin: {
      contents: `import { Tour } from './tourEngine';
        import { bbsChapter } from './chapters/bbs';
        export async function promptLine(outcome) {
          const tour = new Tour([bbsChapter]);
          const step = bbsChapter.steps.find(step => step.id === 'bbs-login');
          tour.live = () => true;
          window.addEventListener('gm-tour-act', event => event.detail.ready(outcome), { once: true });
          let spoken = false;
          await tour.act(bbsChapter, step, undefined, 0, () => { spoken = true; });
          return spoken;
        }
        export function start(previous) {
          const intro = { ...bbsChapter, id: 'intro', steps: [
            { id: 'one', action: 'say', say: 'First stop.' },
            { id: 'two', action: 'say', say: 'Second stop.' },
            { id: 'absent', action: 'point', optional: true, target: { css: '.absent' }, say: 'Absent.' }
          ] };
          return new Tour(previous ? [intro, bbsChapter] : [bbsChapter]).start();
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

async function start(page: Page, owned: boolean, previous = false) {
  await page.route('http://localhost/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<main class="desk" data-pc-busy><section class="desk-scene"><button class="modem">Modem</button><div class="crt">Screen</div></section></main>',
    }),
  );
  await page.goto('http://localhost/#/desk');
  if (owned) await page.locator('.desk').evaluate((el) => el.setAttribute('data-tour-bbs', 'on'));
  await page.addScriptTag({ content: script });
  await page.evaluate(() => window.addEventListener('gm-tour-act', (event) => (event as CustomEvent<import('./pageAct').ActDetail>).detail.ready?.('shown')));
  await page.evaluate(`fixture.start(${previous})`);
  await page.locator('.tour-pause').click();
}

const caption = (page: Page, text: string) => page.locator('.tour-caption').filter({ hasText: text }).waitFor();
const bbs = (page: Page, id: string) =>
  caption(
    page,
    captionOf(
      bbsChapter,
      bbsChapter.steps.find((s) => s.id === id)!,
    ),
  );

it('disables Back at the first playable busy warning and ignores Left Arrow', async () => {
  const page = await browser.newPage();
  try {
    await start(page, false);
    await bbs(page, 'bbs-busy');
    expect(await page.locator('.tour-back').isDisabled()).toBe(true);
    // Replaying the warning would hide the ring and set the caption again.
    await page.evaluate(() => {
      const caption = document.querySelector<HTMLElement>('.tour-caption')!;
      new MutationObserver(() => {
        caption.dataset.replayed = 'true';
      }).observe(caption, { childList: true });
    });
    await page.keyboard.press('ArrowLeft');
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await page.locator('.tour-caption').getAttribute('data-replayed')).toBeNull();
    await page.locator('.tour-next').click();
    await page.locator('.tour-bar').waitFor({ state: 'detached' });
  } finally {
    await page.close();
  }
});

it('moves focus to Next when Back returns to the first step so Right Arrow can advance', async () => {
  const page = await browser.newPage();
  try {
    await start(page, true);
    await bbs(page, 'bbs-hello');
    await page.keyboard.press('ArrowRight');
    await bbs(page, 'bbs-sysop');
    const back = page.locator('.tour-back');
    await back.press('Enter');
    await bbs(page, 'bbs-hello');
    expect(await back.isDisabled()).toBe(true);
    expect(await page.locator('.tour-next:focus').count()).toBe(1);
    await page.keyboard.press('ArrowRight');
    await bbs(page, 'bbs-sysop');
  } finally {
    await page.close();
  }
});

it('stays on the first step while Enter is held on Back and advances on a fresh Enter', async () => {
  const page = await browser.newPage();
  try {
    await start(page, true);
    for (const id of ['bbs-hello', 'bbs-sysop']) {
      await bbs(page, id);
      await page.keyboard.press('ArrowRight');
    }
    await bbs(page, 'bbs-dial');
    await page.keyboard.press('Shift+Tab');
    const back = page.locator('.tour-back');
    expect(await page.locator('.tour-back:focus').count()).toBe(1);
    await page.clock.install();
    // Chromium marks each down after the first as a repeat until the matching up.
    for (const step of [2, 1, 1, 1, 1]) {
      await page.keyboard.down('Enter');
      await page.clock.runFor(140);
      expect(await page.locator('.tour-count').textContent()).toContain(` · ${step} of `);
      if (step === 1) {
        expect(await back.isDisabled()).toBe(true);
        expect(await page.locator('.tour-next:focus').count()).toBe(1);
      }
    }
    await page.keyboard.up('Enter');
    await page.keyboard.press('Enter');
    await bbs(page, 'bbs-sysop');
  } finally {
    await page.close();
  }
});

it('returns from the busy warning to the preceding chapter’s last playable step', async () => {
  const page = await browser.newPage();
  // Two chapters show a 2.6 s title card at each crossing: a fake page clock runs them on demand.
  await page.clock.install();
  const shows = async (text: string) => {
    const shown = page.locator('.tour-caption').filter({ hasText: text });
    for (let t = 0; t < 10000 && !(await shown.count()); t += 100) await page.clock.runFor(100);
    await shown.waitFor({ timeout: 1000 });
  };
  try {
    await start(page, false, true);
    await shows('First stop.');
    await page.locator('.tour-next').click();
    await shows('Second stop.');
    await page.locator('.tour-next').click();
    await shows(
      captionOf(
        bbsChapter,
        bbsChapter.steps.find((s) => s.id === 'bbs-busy')!,
      ),
    );
    await page.locator('.tour-back').click();
    await shows('Second stop.');
    await page.keyboard.press('ArrowLeft');
    await shows('First stop.');
  } finally {
    await page.close();
  }
}, 20000);

it('skips the busy warning in both directions between Dial and Login on an owned call', async () => {
  const page = await browser.newPage();
  try {
    await start(page, true);
    for (const id of ['bbs-hello', 'bbs-sysop', 'bbs-dial']) {
      await bbs(page, id);
      await page.locator('.tour-next').click();
    }
    await bbs(page, 'bbs-login');
    await page.keyboard.press('ArrowLeft');
    await bbs(page, 'bbs-dial');
    await page.locator('.tour-next').click();
    await bbs(page, 'bbs-login');
    await page.locator('.tour-next').click();
    await bbs(page, 'bbs-ratio');
    // Login's optional screen is gone by the time the visitor presses Back.
    await page.locator('.crt').evaluate((el) => el.remove());
    await page.locator('.tour-back').click();
    await bbs(page, 'bbs-dial');
  } finally {
    await page.close();
  }
});

it('speaks a held line only when the prompt was shown', async () => {
  const page = await browser.newPage();
  try {
    await page.route('http://localhost/**', (route) => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
    await page.goto('http://localhost/');
    await page.addScriptTag({ content: script });
    for (const outcome of ['lost', 'timed-out', 'shown']) {
      expect(await page.evaluate(`fixture.promptLine('${outcome}')`)).toBe(outcome === 'shown');
    }
  } finally {
    await page.close();
  }
});
