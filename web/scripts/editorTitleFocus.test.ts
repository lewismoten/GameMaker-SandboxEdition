// A restored editor route must show its focused filename even in the compact phone header.
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { expect, it } from 'vitest';
import { launch } from './perfLib';

it('reveals the phone file heading during route focus and clips it again on Tab', async () => {
  const bundle = await build({ entryPoints: ['src/routeFocus.ts'], bundle: true, write: false, format: 'iife', globalName: 'routeFocus' });
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent('<main class="editor"><div class="file-head"><h1 class="file-title">mygame.map</h1><button>File actions</button></div></main>');
    await page.addStyleTag({ content: ':root { --focus: orange; }' + readFileSync('src/editor/shell/editorHead.css', 'utf8') });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate("routeFocus.focusNewView(document.querySelector('main'), true)");
    const title = page.locator('h1:focus');
    expect(await title.evaluate((el) => [getComputedStyle(el).clipPath, getComputedStyle(el).outlineStyle])).toEqual(['none', 'solid']);
    expect((await title.boundingBox())?.height).toBeGreaterThan(1);
    await page.keyboard.press('Tab');
    expect(await page.locator(':focus').textContent()).toBe('File actions');
    expect((await page.locator('h1').boundingBox())?.height).toBe(1);
  } finally {
    await browser.close();
  }
}, 30_000);

it.each(['Escape', 'automatic completion', 'Close tour'])(
  'focuses the restored editor view after %s',
  async (ending) => {
    const bundle = await build({
      stdin: { contents: "export { Tour } from './src/tour/tourEngine'; export * from './src/routeFocus'", resolveDir: process.cwd() },
      bundle: true,
      write: false,
      format: 'iife',
      globalName: 'fixture',
      define: { 'import.meta.url': 'location.href', 'import.meta.env.DEV': 'false' },
      loader: { '.css': 'empty' },
    });
    const browser = await launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const overview = ending === 'Close tour';
      const personal = overview ? '#/p/mine' : '#/p/mine/mygame.map';
      const sample = '#/p/look:logic/kitchen.map';
      await page.route('http://fixture.test/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<button class="tour-btn">Tour</button><main></main>' }),
      );
      await page.goto('http://fixture.test/' + personal);
      await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      await page.addStyleTag({
        content: ['editor.css', 'workspace.css', 'editorHead.css'].map((file) => readFileSync(`src/editor/shell/${file}`, 'utf8')).join('\n'),
      });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.clock.setFixedTime(10000);
      await page.evaluate('fixture.trackPersonInput()');
      await page.locator('.tour-btn').focus();
      await page.keyboard.press('Enter');
      await page.clock.setFixedTime(15000);
      await page.evaluate(`new fixture.Tour([{ page: 'editor', hash: '${sample}', always: true, ready: '#ready', steps: [
      { id: 'skipped', optional: true, target: { css: '#absent' } }
    ] }]).start()`);
      await page.waitForURL('**/' + sample);
      if (ending === 'Escape') await page.keyboard.press('Escape');
      else if (ending === 'Close tour') {
        expect(await page.locator('#ready').count()).toBe(0);
        expect(await page.locator('html').evaluate((el) => el.classList.contains('tour-on'))).toBe(true);
        await page.getByRole('button', { name: 'Close tour' }).click();
        expect(await page.getByRole('button', { name: 'Close tour' }).count()).toBe(0);
        expect(await page.locator('html').evaluate((el) => el.classList.contains('tour-on'))).toBe(false);
      } else await page.locator('.tour-btn').evaluate((el) => (el.id = 'ready'));
      await page.waitForURL('**/' + personal);
      expect(await page.locator(':focus').textContent()).toBe('Tour');
      if (overview) {
        await page.locator('main').evaluate((el) => {
          el.outerHTML = '<div id="content"><main aria-label="Editor"><button>Controls</button></main></div>';
        });
        const requested = await page.evaluate(`(() => {
          const requested = fixture.takeFilenameFocus(location.hash);
          fixture.focusNewView(document.querySelector('#content'), false, requested);
          return requested;
        })()`);
        expect(requested).toBe(true);
        const landmark = page.getByRole('main', { name: 'Editor' });
        expect(await landmark.isVisible()).toBe(true);
        expect(await landmark.evaluate((el) => el === document.activeElement)).toBe(true);
        return;
      }
      await page.locator('main').evaluate((el) => {
        el.setAttribute('class', 'editor');
        el.innerHTML =
          '<div class="row file-head" style="justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px"><h1 class="file-title">mygame.map</h1><button>File actions</button></div>';
      });
      await page.evaluate(`fixture.focusNewView(document.querySelector('main'), false, fixture.takeFilenameFocus(location.hash))`);
      const heading = page.getByRole('heading', { name: 'mygame.map', level: 1 });
      expect(await heading.evaluate((el) => el === document.activeElement)).toBe(true);
      const style = await heading.evaluate((el) => {
        const css = getComputedStyle(el);
        const bounds = el.getBoundingClientRect();
        const color = (value: string) => {
          const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
          return [parts[0], parts[1], parts[2], parts[3] ?? 1];
        };
        const foreground = color(css.outlineColor);
        const background = color(getComputedStyle(document.body).backgroundColor);
        const blended = foreground.slice(0, 3).map((channel, i) => channel * foreground[3] + background[i] * (1 - foreground[3]));
        const luminance = (rgb: number[]) =>
          rgb.reduce((sum, channel, i) => {
            const value = channel / 255;
            return sum + [0.2126, 0.7152, 0.0722][i] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
          }, 0);
        const light = [luminance(blended), luminance(background.slice(0, 3))].sort((a, b) => b - a);
        const extent = parseFloat(css.outlineWidth) + parseFloat(css.outlineOffset);
        const ring = { left: bounds.left - extent, right: bounds.right + extent, top: bounds.top - extent, bottom: bounds.bottom + extent };
        let visible =
          css.visibility === 'visible' && Number(css.opacity) > 0 && ring.left >= 0 && ring.top >= 0 && ring.right <= innerWidth && ring.bottom <= innerHeight;
        for (let parent = el.parentElement; parent; parent = parent.parentElement) {
          const parentStyle = getComputedStyle(parent);
          const rect = parent.getBoundingClientRect();
          visible &&= parentStyle.visibility === 'visible' && Number(parentStyle.opacity) > 0 && parentStyle.clipPath === 'none';
          if (parentStyle.overflowX !== 'visible') visible &&= ring.left >= rect.left && ring.right <= rect.right;
          if (parentStyle.overflowY !== 'visible') visible &&= ring.top >= rect.top && ring.bottom <= rect.bottom;
        }
        return {
          clip: css.clipPath,
          outline: css.outlineStyle,
          width: parseFloat(css.outlineWidth),
          height: bounds.height,
          alpha: foreground[3],
          contrast: (light[0] + 0.05) / (light[1] + 0.05),
          visible,
          headBackground: getComputedStyle(el.parentElement!).backgroundColor,
          editorBackground: getComputedStyle(el.closest('.editor')!).backgroundColor,
        };
      });
      expect(style.clip).toBe('none');
      expect(style.outline).not.toBe('none');
      expect(style.width).toBeGreaterThan(0);
      expect(style.height).toBeGreaterThan(1);
      expect(style.headBackground).toBe('rgba(0, 0, 0, 0)');
      expect(style.editorBackground).toBe('rgba(0, 0, 0, 0)');
      expect(style.alpha).toBeGreaterThan(0);
      expect(style.contrast).toBeGreaterThanOrEqual(3);
      expect(style.visible).toBe(true);
      await page.keyboard.press('Tab');
      expect(await page.getByRole('button', { name: 'File actions' }).evaluate((el) => el === document.activeElement)).toBe(true);
      expect(await heading.evaluate((el) => getComputedStyle(el).clipPath)).toBe('inset(50%)');
      expect(await page.evaluate('fixture.takeFilenameFocus(location.hash)')).toBe(false);
    } finally {
      await browser.close();
    }
  },
  30000,
);

it.each([
  { control: 'link', delay: 0 },
  { control: 'link', delay: 5000 },
  { control: 'button', delay: 5000 },
] as const)(
  'claims one $control activation across a $delay ms render',
  async ({ control, delay }) => {
    const bundle = await build({ entryPoints: ['src/routeFocus.ts'], bundle: true, write: false, format: 'iife', globalName: 'routeFocus' });
    const browser = await launch();
    try {
      const page = await browser.newPage();
      await page.route('http://fixture.test/**', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: '<a href="#/help">Help</a><button onclick="location.hash=this.dataset.to" data-to="#/help">Open help</button><main><h1>Page</h1></main>',
        }),
      );
      await page.goto('http://fixture.test/#/');
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.clock.setFixedTime(10000);
      await page.evaluate(`routeFocus.trackPersonInput();
      window.addEventListener('hashchange', e => {
        const focus = routeFocus.takeNavigationFocus(e);
        window.finishRender = () => routeFocus.focusNewView(document.querySelector('main'), focus);
      })`);
      if (control === 'button') await page.getByRole(control).press('Enter');
      else await page.getByRole(control).click();
      await page.waitForFunction('window.finishRender !== undefined');
      await page.clock.setFixedTime(10000 + delay);
      await page.evaluate('window.finishRender(); delete window.finishRender');
      expect(await page.locator('h1:focus').count()).toBe(1);
      await page.locator('a').focus();
      await page.goBack();
      await page.waitForFunction('window.finishRender !== undefined');
      await page.evaluate('window.finishRender()');
      expect(await page.locator('a:focus').count()).toBe(1);
    } finally {
      await browser.close();
    }
  },
  30000,
);
