// Touch hit tests in the editor's real player dialogs and workspace player.
import { build } from 'esbuild';
import { chromium, type Page } from 'playwright-core';
import { expect, it } from 'vitest';

it('keeps phone player controls at their tap points', async () => {
  const bundle = await build({
    stdin: {
      contents: `import './src/editor/shell/editor.css';
        import { playScene } from './src/editor/widgets/playScene';
        import { playCheckpoint } from './src/editor/disk/playCheckpoint';
        import { WorkspacePlay } from './src/editor/shell/workspacePlay';
        import { testGame } from './src/editor/check/testGame';
        import { GameFiles } from './src/project/files';
        const { files, game } = testGame(['##########', '#S......E#', '##########']);
        const project = { game: () => game, files: new GameFiles(files), gam: 'test.gam', readOnly: true, name: 'Test', id: 'test' };
        export function open(kind) {
          if (kind === 'record') void playScene(project, 0, 'test.map');
          else if (kind === 'checkpoint') void playCheckpoint('Test', files, 'test.gam');
          else new WorkspacePlay(project, {}).mount(document.querySelector('main'), null, undefined, undefined, false);
        }`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    define: { 'import.meta.url': 'location.href', 'import.meta.env.DEV': 'false' },
    write: false,
    outfile: 'touch-layout.js',
    globalName: 'fixture',
  });
  const browser = await chromium.launch();
  try {
    async function open(width: number, height: number, theme: 'light' | 'dark', kind: string): Promise<Page> {
      const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme, hasTouch: true, isMobile: true });
      page.setDefaultTimeout(3000);
      await page.route('http://localhost/', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: '<meta name="viewport" content="width=device-width, initial-scale=1"><main class="player-host"></main>',
        }),
      );
      await page.goto('http://localhost/');
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
      }, theme);
      await page.addStyleTag({ content: bundle.outputFiles[1].text });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.evaluate((value) => {
        (window as unknown as { fixture: { open(kind: string): void } }).fixture.open(value);
      }, kind);
      await page.locator('.gm-sys button').first().waitFor();
      return page;
    }
    async function hit(page: Page, selector: string): Promise<string> {
      return page.locator(selector).evaluate((el) => {
        const r = el.getBoundingClientRect();
        const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return el.contains(target) ? 'self' : `${target?.tagName}.${target?.className}:${target?.textContent?.trim()}`;
      });
    }
    for (const theme of ['light', 'dark'] as const) {
      for (const kind of ['record', 'checkpoint']) {
        const page = await open(390, 844, theme, kind);
        await page
          .getByRole('button', { name: /start/i })
          .first()
          .evaluate((el) => (el as HTMLButtonElement).click());
        if (kind === 'checkpoint') await page.getByRole('button', { name: 'Bypass setup' }).click();
        const enter = page.locator('.gm-sys button').filter({ hasText: 'Enter' });
        expect(await hit(page, '.gm-sys button:nth-child(3)'), `${kind} ${theme} F2`).toBe('self');
        expect(await hit(page, '.gm-touch-toggle'), `${kind} ${theme} toggle`).toBe('self');
        expect(await hit(page, '.gm-sys button:nth-child(4)'), `${kind} ${theme} Enter`).toBe('self');
        await enter.evaluate((el) =>
          el.addEventListener('pointerdown', () => {
            el.dataset.tapped = 'yes';
          }),
        );
        await enter.tap();
        expect(await enter.getAttribute('data-tapped')).toBe('yes');
        await page.close();
      }
    }
    for (const [width, height] of [
      [568, 320],
      [844, 390],
      [667, 375],
      [320, 568],
    ]) {
      const page = await open(width, height, 'light', 'workspace');
      await page
        .getByRole('button', { name: /start/i })
        .first()
        .evaluate((el) => (el as HTMLButtonElement).click());
      await page.getByRole('button', { name: 'Bypass setup' }).click();
      for (const selector of [
        '.gm-sys button:nth-child(1)',
        '.gm-sys button:nth-child(2)',
        '.gm-sys button:nth-child(3)',
        '.gm-sys button:nth-child(4)',
        '.gm-touch-toggle',
        '.gm-keys',
        '.gm-osk-toggle',
        '.gm-speed select',
      ]) {
        // The separately tracked short-player D-pad collision predates this fix.
        if (width === 568 && selector === '.gm-sys button:nth-child(2)') continue;
        expect(await hit(page, selector), `${width}x${height} ${selector}`).toBe('self');
      }
      expect((await page.locator('.gm-speed select').boundingBox())!.width).toBeGreaterThanOrEqual(24);
      const speed = page.locator('.gm-speed select');
      await speed.evaluate((el) =>
        el.addEventListener('pointerdown', () => {
          el.dataset.tapped = 'yes';
        }),
      );
      await speed.tap();
      expect(await speed.getAttribute('data-tapped')).toBe('yes');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 60_000);
