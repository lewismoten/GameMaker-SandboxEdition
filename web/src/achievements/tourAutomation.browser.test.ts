// A guided visit can start before the guides load, and a tour action can finish after they close.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../test/editorBrowser';

it.each(['cast', 'library'])(
  'opens the %s tour without earning a visit while the guides load',
  async (section) => {
    const { page, close } = await editorBrowser();
    let release!: () => void;
    const loading = new Promise<void>((resolve) => (release = resolve));
    try {
      await page.route('**/src/tour/tourStart.ts', async (route) => {
        await loading;
        await route.continue();
      });
      const url = new URL('/index.html#/' + section, page.url());
      const earned = () =>
        page.evaluate(`(async () => {
      const { loadAchievements } = await import('/src/achievements/store.ts');
      return !!(await loadAchievements()).unlocked['${section}-visit'];
    })()`);
      await page.goto(url.href + '?tour=' + section);
      await page.locator('.content .' + section).waitFor();
      expect(await earned()).toBe(false);
      release();
      await page.locator('html.tour-on').waitFor({ state: 'attached' });
      await page.keyboard.press('Escape');
      await page.reload();
      await page.locator('.content .' + section).waitFor();
      expect(await earned()).toBe(true);
    } finally {
      release();
      await close();
    }
  },
  30000,
);

it('credits a completed Level check only when the visitor started it', async () => {
  const { page, close } = await editorBrowser();
  try {
    const results = await page.evaluate(`(async () => {
      const { checkRun } = await import('/src/editor/editors/map/check/checkRun.ts');
      const { GameFiles } = await import('/src/project/files.ts');
      const { Project } = await import('/src/editor/core/project.ts');
      const { loadAchievements } = await import('/src/achievements/store.ts');
      await loadAchievements();
      const project = new Project('look:test', 'Look', 'test.gam', new GameFiles());
      project.readOnly = { title: 'Look', attempted() {} };
      const run = checkRun({ project, file: 'test.map', scene: 2 }, {
        runBtn: document.createElement('button'), bar: document.createElement('progress'),
        status: document.createElement('p'), progressLine: document.createElement('p'),
        clearFocus() {}, paint() {}, render() {}
      });
      let finish;
      window.Worker = class {
        postMessage() {
          finish = () => this.onmessage({ data: { kind: 'done', report: { runs: [], findings: [], ms: 15 } } });
        }
        terminate() {}
      };
      const earned = [];
      for (const guided of [true, false]) {
        document.documentElement.classList.toggle('tour-on', guided);
        const pending = run.run();
        document.documentElement.classList.remove('tour-on');
        finish();
        await pending;
        earned.push(!!(await loadAchievements()).unlocked['check-run']);
      }
      return { ms: run.state.saved.ms, earned };
    })()`);
    expect(results).toEqual({ ms: 15, earned: [false, true] });
  } finally {
    await close();
  }
}, 30000);

it('keeps the DOS tour boot and its Game-Maker restart out of the profile', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.route('**/gm/index.json', (route) => route.fulfill({ json: [{ name: 'GM.EXE', size: 1 }] }));
    await page.route('**/games/catalog.json', (route) => route.fulfill({ json: [] }));
    const badges = () =>
      page.evaluate(`(async () => {
      const { loadAchievements } = await import('/src/achievements/store.ts');
      const { unlocked } = await loadAchievements();
      return ['desk-power', 'desk-gm'].filter(id => unlocked[id]);
    })()`);
    await page.goto(new URL('/dos.html?tour=dos&run=dos', page.url()).href);
    await page.locator('html.tour-on').waitFor({ state: 'attached' });
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('gm-tour-act', { detail: { do: 'copy-check' } })));
    const manual = page.locator('.rs-panel.rs-manual');
    await manual.waitFor();
    await page.keyboard.press('Escape');
    await manual.waitFor({ state: 'hidden' });
    await manual.waitFor();
    expect(await badges()).toEqual([]);

    const power = page.getByRole('button', { name: 'Power', exact: true });
    await power.click();
    await power.click();
    await page.getByRole('button', { name: 'Game-Maker', exact: true }).click();
    await expect.poll(badges, { timeout: 15000 }).toEqual(['desk-power', 'desk-gm']);
  } finally {
    await close();
  }
}, 60000);
