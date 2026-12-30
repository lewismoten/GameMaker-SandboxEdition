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
        import { TouchControls } from './src/player/touch';
        import { Keyboard } from '@lewismoten/gamemaker-sandbox-engine/input/keyboard';
        import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
        const { files, game } = testGame(['##########', '#S......E#', '##########']);
        const character = parseCharacter(files.get('test.chr'));
        character.sequences[7].key = 57 << 8;
        character.sequences[8].key = 28 << 8;
        files.set('test.chr', serializeCharacter(character));
        export let recorded;
        const project = { game: () => game, files: new GameFiles(files), gam: 'test.gam', readOnly: true, name: 'Test', id: 'test', extras: () => undefined, setExtras() {} };
        export function open(kind) {
          if (kind === 'labels') {
            document.body.style.margin = '0';
            const host = document.querySelector('main');
            host.classList.add('gm-player');
            host.style.cssText = 'width:100vw;height:100vh;max-height:none';
            const controls = new TouchControls(new Keyboard(), { keys: { 57: { short: 'Jump or honk' } } });
            controls.attach(host);
            controls.setSequences(character.sequences);
          } else if (kind === 'record') void playScene(project, 2, 'test.map').then(result => { recorded = result; });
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
      for (const [width, height] of [
        [390, 844],
        [844, 390],
      ]) {
        for (const kind of ['record', 'checkpoint']) {
          const page = await open(width, height, theme, kind);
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
          if (kind === 'record') {
            await expect.poll(() => page.locator('.gm-actions button').count()).toBe(2);
            expect(await hit(page, '.gm-actions button:nth-child(1)'), `${theme} Jump`).toBe('self');
            expect(await hit(page, '.gm-actions button:nth-child(2)'), `${theme} Throw`).toBe('self');
            await page.getByRole('button', { name: '■ Done', exact: true }).click();
            await expect
              .poll(() => page.evaluate(() => (window as unknown as { fixture: { recorded?: { heatTicks: number } } }).fixture.recorded?.heatTicks ?? 0))
              .toBeGreaterThan(0);
          }
          await page.close();
        }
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
    for (const theme of ['light', 'dark'] as const) {
      for (const [width, height] of [
        [390, 844],
        [844, 390],
      ]) {
        const page = await open(width, height, theme, 'labels');
        const corners = await page.locator('.gm-act-key').evaluate((el) => {
          const key = el.getBoundingClientRect();
          const button = el.closest('button')!.getBoundingClientRect();
          const cx = button.x + button.width / 2;
          const cy = button.y + button.height / 2;
          // A rectangle can fit the button's box while its text clips against the round edge.
          return [key.left, key.right].flatMap((x) =>
            [key.top, key.bottom].map((y) => ((x - cx) / (button.width / 2)) ** 2 + ((y - cy) / (button.height / 2)) ** 2),
          );
        });
        for (const corner of corners) expect(corner, `${width}x${height} ${theme} key label`).toBeLessThanOrEqual(1);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}, 60_000);
