// Touch hit tests in the editor's real player dialogs and workspace player.
import { build } from 'esbuild';
import { chromium, type Page } from 'playwright-core';
import { expect, it } from 'vitest';

it('keeps phone player controls at their tap points', async () => {
  const bundle = await build({
    stdin: {
      contents: `import './src/editor/shell/editor.css';
        import './src/editor/shell/dialogsPhone.css';
        import './src/editor/shell/workspace.css';
        import './src/editor/shell/shellTouch.css';
        import { TakeRecorder } from './src/editor/check/walk/takes';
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
        const six = parseCharacter(files.get('test.chr'));
        [30, 31, 32, 33].forEach((scan, i) => { six.sequences[9 + i].key = scan << 8; });
        const sixFiles = new Map(files);
        sixFiles.set('test.chr', serializeCharacter(six));
        export let recorded;
        // the recording's own recorder, so a test reads the keys it kept
        export let takes;
        const doRecord = TakeRecorder.prototype.doRecord;
        TakeRecorder.prototype.doRecord = function (key) { takes = this; doRecord.call(this, key); };
        const project = { game: () => game, files: new GameFiles(files), gam: 'test.gam', readOnly: true, name: 'Test', id: 'test', extras: () => undefined, setExtras() {} };
        export function open(kind) {
          if (kind === 'labels') {
            document.body.style.margin = '0';
            const host = document.querySelector('main');
            host.classList.add('gm-player');
            host.style.cssText = 'width:100vw;height:100vh;max-height:none';
            // Snowbound's shipped name for Space, and a name that wraps
            const controls = new TouchControls(new Keyboard(), { keys: { 57: { short: 'Snowball' }, 28: { short: 'Jump or honk' } } });
            controls.attach(host);
            controls.setSequences(character.sequences);
          } else if (kind === 'record') void playScene(project, 2, 'test.map').then(result => { recorded = result; });
          else if (kind === 'record6') void playScene({ ...project, files: new GameFiles(sixFiles) }, 2, 'test.map');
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
    async function start(page: Page): Promise<void> {
      await page
        .getByRole('button', { name: /start/i })
        .first()
        .evaluate((el) => (el as HTMLButtonElement).click());
    }
    /** The scan codes the recording's recorder has kept (releases have 128 added). */
    async function taken(page: Page): Promise<number[]> {
      return page.evaluate(() => (window as unknown as { fixture: { takes?: { taken: { key: number }[] } } }).fixture.takes?.taken.map((t) => t.key) ?? []);
    }
    /** Taps the center of each button on the touch screen, then waits for its press and release to reach the recorder. */
    async function tapActions(page: Page, buttons: number, scans: number[], label: string): Promise<void> {
      for (let i = 0; i < buttons; i++) {
        const button = page.locator(`.gm-actions button:nth-child(${i + 1})`);
        expect(await hit(page, `.gm-actions button:nth-child(${i + 1})`), `${label} action ${i + 1}`).toBe('self');
        const box = (await button.boundingBox())!;
        const before = (await taken(page)).length;
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await expect.poll(async () => (await taken(page)).slice(before), { message: `${label} action ${i + 1} scans` }).toEqual([scans[i], scans[i] + 128]);
      }
    }
    /** The touch controls are still shown, and were not saved as hidden. */
    async function stillShown(page: Page, label: string): Promise<void> {
      expect(await page.locator('.gm-touch').evaluate((el) => el.classList.contains('gm-touch-hidden')), `${label} hidden`).toBe(false);
      expect(await page.locator('.gm-touch-toggle').getAttribute('aria-pressed'), `${label} toggle`).toBe('true');
      expect(await page.evaluate(() => localStorage.getItem('gm-touch-controls')), `${label} saved`).not.toBe('hidden');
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
            // each action's own press and release reach the take, in order (Space 57, Enter 28)
            await tapActions(page, 2, [57, 28], `${width}x${height} ${theme}`);
            await page.getByRole('button', { name: '■ Done', exact: true }).click();
            await expect
              .poll(() => page.evaluate(() => (window as unknown as { fixture: { recorded?: { heatTicks: number } } }).fixture.recorded?.heatTicks ?? 0))
              .toBeGreaterThan(0);
          }
          await page.close();
        }
      }
    }
    // A phone upright: the recording's player is short and wide, so six actions page to the
    // rows under the system keys and toolbar, and no tap lands on the 🎮 switch.
    for (const theme of ['light', 'dark'] as const) {
      const page = await open(375, 812, theme, 'record6');
      await start(page);
      await page.locator('.gm-sys button').filter({ hasText: 'Enter' }).tap();
      await expect.poll(() => page.locator('.gm-actions button').count()).toBeGreaterThan(0);
      const label = `375x812 ${theme}`;
      const order = [57, 28, 30, 31, 32, 33];
      for (let done = 0, turn = 1; done < order.length; turn++) {
        const count = await page.locator('.gm-actions button:not(.gm-more)').count();
        await tapActions(page, count, order.slice(done), `${label} page ${turn}`);
        done += count;
        if (done < order.length) {
          await page.locator('.gm-actions .gm-more').tap();
          await expect.poll(() => page.locator('.gm-actions .gm-more').textContent()).toMatch(new RegExp(`^More ${turn + 1}/`));
        }
      }
      await stillShown(page, label);
      await page.close();
    }
    // A 320 px phone's recording: every system key, the pad's four directions, the switch
    // and the speed menu are where a thumb lands.
    for (const theme of ['light', 'dark'] as const) {
      const page = await open(320, 568, theme, 'record');
      await start(page);
      await page.locator('.gm-sys button').filter({ hasText: 'Enter' }).tap();
      await expect.poll(() => page.locator('.gm-actions button').count()).toBe(2);
      const label = `320x568 ${theme}`;
      for (const selector of [1, 2, 3, 4]
        .map((n) => `.gm-sys button:nth-child(${n})`)
        .concat('.gm-touch-toggle', '.gm-keys', '.gm-osk-toggle', '.gm-speed select'))
        expect(await hit(page, selector), `${label} ${selector}`).toBe('self');
      const sectors = await page.locator('.gm-pad').evaluate((pad) => {
        const r = pad.getBoundingClientRect();
        const cx = r.x + r.width / 2;
        const cy = r.y + r.height / 2;
        const reach = (r.width / 2) * 0.6;
        return [
          [0, -reach],
          [-reach, 0],
          [reach, 0],
          [0, reach],
        ].map(([dx, dy]) => pad.contains(document.elementFromPoint(cx + dx, cy + dy)));
      });
      expect(sectors, `${label} pad up, left, right, down`).toEqual([true, true, true, true]);
      expect((await page.locator('.gm-speed select').boundingBox())!.width, `${label} speed width`).toBeGreaterThanOrEqual(24);
      await tapActions(page, 2, [57, 28], label);
      await stillShown(page, label);
      await page.close();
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
        const label = `${width}x${height} ${theme}`;
        // every visible line (each line of the name and the key under it) inside the round button
        const lines = await page.locator('.gm-actions button').evaluateAll((buttons) =>
          buttons.map((b) => {
            const button = b.getBoundingClientRect();
            const cx = button.x + button.width / 2;
            const cy = button.y + button.height / 2;
            // each line of text (not the spans' boxes, which span the button's width)
            const texts: Text[] = [];
            const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
            while (walk.nextNode()) if (walk.currentNode.textContent!.trim()) texts.push(walk.currentNode as Text);
            const rects = texts.flatMap((t) => {
              const range = document.createRange();
              range.selectNodeContents(t);
              return [...range.getClientRects()];
            });
            // A rectangle can fit the button's box while its text clips against the round edge.
            const worst = Math.max(
              ...rects.flatMap((line) =>
                [line.left, line.right].flatMap((x) =>
                  [line.top, line.bottom].map((y) => ((x - cx) / (button.width / 2)) ** 2 + ((y - cy) / (button.height / 2)) ** 2),
                ),
              ),
            );
            return { text: b.textContent, aria: b.getAttribute('aria-label'), lines: rects.length, worst };
          }),
        );
        expect(
          lines.map((l) => [l.text, l.aria, l.lines]),
          label,
        ).toEqual([
          // too wide for the circle: the key's own name, with the game's name kept for a screen reader
          ['Space', 'Space, Snowball', 1],
          // the name's two lines and the key under them
          ['Jump or honk (Enter)', 'Jump or honk (Enter)', 3],
        ]);
        for (const line of lines) expect(line.worst, `${label} ${line.text}`).toBeLessThanOrEqual(1);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}, 60_000);
