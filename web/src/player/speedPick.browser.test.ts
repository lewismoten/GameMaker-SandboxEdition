// Walk the mounted player's toolbar with real keyboard input while a level is running.
import { costsFor } from '@lewismoten/gamemaker-sandbox-engine/engine/slowPc';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('removes toolbar listeners after repeated mount/stop cycles on the same container', async () => {
  const bundle = await build({
    stdin: {
      contents: `import { mountPlayer } from './src/player/player';
      import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
      export async function cycle() {
        const player = mountPlayer(document.querySelector('main'), new GameFiles(), 'test.gam', { record: true });
        player.stop();
        await player.done;
      }`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    define: { 'import.meta.url': 'location.href', 'import.meta.env.DEV': 'false' },
    write: false,
    outfile: 'lifecycle.js',
    globalName: 'fixture',
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/', (route) => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
    await page.goto('http://localhost/');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const cdp = await page.context().newCDPSession(page);
    const counts = async (expression: string, types: string[]) => {
      const { result } = await cdp.send('Runtime.evaluate', { expression });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId! });
      return types.map((type) => listeners.filter((l) => l.type === type).length);
    };
    const baseline = {
      window: await counts('window', ['blur']),
      container: await counts('document.querySelector("main")', ['keydown', 'keyup']),
    };
    for (let n = 0; n < 12; n++) {
      await page.evaluate('fixture.cycle()');
      expect({
        window: await counts('window', ['blur']),
        container: await counts('document.querySelector("main")', ['keydown', 'keyup']),
      }).toEqual(baseline);
    }
  } finally {
    await browser.close();
  }
});

it.each([
  [1440, 900, 'light'],
  [1440, 900, 'dark'],
  [390, 844, 'light'],
  [390, 844, 'dark'],
] as const)(
  'switches between DOS input and native toolbar navigation at %i × %i (%s)',
  async (width, height, theme) => {
    const bundle = await build({
      stdin: {
        contents: `import { mountPlayer } from './src/player/player';
        import { testGame } from './src/editor/check/testGame';
        import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
        import { parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
        import { costsFor } from '@lewismoten/gamemaker-sandbox-engine/engine/slowPc';
        export { speedPick } from './src/player/speedPick';
        export const speed = { slowPc: { ...costsFor('286') } };
        export let playerX;
        const { files } = testGame(['##########', '#S......E#', '##########']);
        const hero = parseCharacter(files.get('test.chr'));
        hero.sequences[5].key = 15 << 8; // Walk right with DOS Tab.
        files.set('test.chr', serializeCharacter(hero));
        const player = mountPlayer(document.querySelector('main'), new GameFiles(files), 'test.gam', {
          speed, record: true, back: { href: '#games', label: 'All games' }, snapshotId: 'test',
          onFrame: world => { playerX = world.chr.x[0]; },
        });
        export const keyboard = player.machine.keyboard;
        export const machine = player.machine;
        export const wait = { done: false };`,
        resolveDir: process.cwd(),
      },
      bundle: true,
      define: { 'import.meta.url': 'location.href', 'import.meta.env.DEV': 'false' },
      write: false,
      outfile: 'picker.js',
      globalName: 'fixture',
    });
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme });
      // a stuck step fails on its own line, well inside the test's timeout
      page.setDefaultTimeout(4_000);
      await page.route('http://localhost/', (route) => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
      await page.goto('http://localhost/');
      await page.evaluate((theme) => {
        localStorage.setItem('gm-theme', theme);
        document.documentElement.dataset.theme = theme;
      }, theme);
      await page.addStyleTag({ content: bundle.outputFiles[1].text });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const select = page.getByRole('combobox', { name: 'Run like a' });
      const toggle = page.getByRole('button', { name: 'F1–F10 and other on-screen keys' });
      // Before play, native Tab reaches the picker and arrows change speed without starting
      // the game or handing focus to its canvas. This was the November focus-jump report.
      for (let n = 0; n < 20 && !(await select.evaluate((el) => el === document.activeElement)); n++) await page.keyboard.press('Tab');
      expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Home');
      for (const preset of ['486', '386', '286', 'ps1'] as const) {
        await page.keyboard.press('ArrowDown');
        expect(await select.inputValue()).toBe(preset);
        expect(await page.evaluate('fixture.speed.slowPc')).toEqual(costsFor(preset));
        expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
        expect(await page.locator('.gm-start').count()).toBe(1);
      }
      await page.keyboard.press('ArrowUp'); // Restore the original 286 preset for the running-level checks.
      await page.locator('.gm-start').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction('fixture.playerX === 1');
      await page.keyboard.down('Tab');
      expect(await page.locator('canvas:focus').count()).toBe(1);
      expect(await page.evaluate('fixture.keyboard.down.has(15)')).toBe(true);
      await page.waitForFunction('fixture.playerX > 1');
      // a DOS key wait must outlive the trip into the toolbar and back
      await page.evaluate('fixture.keyboard.typed.length = 0; void fixture.machine.pauseTimeKey().then(() => { fixture.wait.done = true; })');
      await page.keyboard.press('Meta+F6');
      expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      expect(await page.evaluate('fixture.keyboard.down.size')).toBe(0);
      expect(await page.evaluate('fixture.wait.done')).toBe(false);
      await page.keyboard.up('Tab');
      expect(await select.inputValue()).toBe('286');
      await page.keyboard.press('Home');
      expect(await select.inputValue()).toBe('today');
      expect(await page.evaluate('fixture.speed.slowPc')).toBeUndefined();
      for (const preset of ['486', '386', '286'] as const) {
        await page.keyboard.press('ArrowDown');
        expect(await select.inputValue()).toBe(preset);
        expect(await page.evaluate('fixture.speed.slowPc')).toEqual(costsFor(preset));
        expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      }
      await page.keyboard.press('Tab');
      expect(await page.getByRole('button', { name: 'Keys', exact: true }).evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Space');
      const keyMap = page.getByRole('dialog', { name: 'Keys · Game' });
      await keyMap.waitFor();
      await page.keyboard.press('Escape');
      await keyMap.waitFor({ state: 'hidden' });
      expect(await page.locator('canvas:focus').count()).toBe(1);
      await page.keyboard.press('Meta+F6');
      expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('ArrowRight');
      expect(await page.evaluate('fixture.speed.slowPc')).toEqual(costsFor('ps1'));
      expect(await select.inputValue()).toBe('ps1');
      expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Shift+Tab');
      expect(await toggle.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Enter');
      expect(await toggle.getAttribute('aria-expanded')).toBe('true');
      await page.keyboard.press('Meta+F6');
      expect(await page.locator('canvas:focus').count()).toBe(1);
      // the on-screen keys panel sits outside the corner and stops key events itself
      await page.keyboard.press('Meta+F6');
      expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      const inPanel = () => page.evaluate(() => document.activeElement?.closest('.gm-osk') != null);
      for (let n = 0; n < 10 && !(await inPanel()); n++) await page.keyboard.press('Tab');
      expect(await inPanel()).toBe(true);
      await page.keyboard.press('Meta+F6');
      expect(await page.locator('canvas:focus').count()).toBe(1);
      await page.keyboard.down('Tab');
      expect(await page.evaluate('fixture.keyboard.down.has(15)')).toBe(true);
      await page.keyboard.up('Tab');
      expect(await page.evaluate('fixture.keyboard.down.size')).toBe(0);
      // a held Meta+F6 (auto-repeat) doesn't flip focus back and forth; the browser never gets it
      const shiftF6 = (repeat: boolean) =>
        page.evaluate((repeat) => {
          const e = new KeyboardEvent('keydown', { key: 'F6', code: 'F6', metaKey: true, repeat, bubbles: true, cancelable: true });
          document.activeElement!.dispatchEvent(e);
          return { prevented: e.defaultPrevented, onCanvas: document.activeElement?.tagName === 'CANVAS' };
        }, repeat);
      expect(await shiftF6(true)).toEqual({ prevented: true, onCanvas: true });
      expect(await shiftF6(false)).toEqual({ prevented: true, onCanvas: false });
      expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      // toolbar -> game, then Meta comes up before F6: the next F6 repeat targets the canvas without
      // metaKey and must not reach the engine's key queue or wake a pending key wait
      await page.evaluate(
        'fixture.keyboard.typed.length = 0; fixture.wait.done = false; void fixture.machine.pauseTimeKey().then(() => { fixture.wait.done = true; })',
      );
      await page.keyboard.down('Meta');
      await page.keyboard.down('F6');
      expect(await page.locator('canvas:focus').count()).toBe(1);
      await page.keyboard.up('Meta');
      await page.keyboard.down('F6'); // auto-repeat of the held F6, Meta already up
      await page.keyboard.up('F6');
      expect(await page.evaluate('fixture.keyboard.typed.length')).toBe(0);
      expect(await page.evaluate('fixture.wait.done')).toBe(false);
      expect(await page.locator('canvas:focus').count()).toBe(1);
      await page.keyboard.press('Meta+F6');
      expect(await select.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Meta+F6');
      // macOS can drop the keyup of a key released while Cmd is held: a later plain F6 press must
      // still reach the engine whole, its keyup included, so F6 isn't left held down
      expect(await shiftF6(false)).toEqual({ prevented: true, onCanvas: false });
      expect(await shiftF6(false)).toEqual({ prevented: true, onCanvas: true });
      await page.keyboard.down('F6');
      expect(await page.evaluate('fixture.keyboard.down.size')).toBe(1);
      await page.keyboard.up('F6');
      expect(await page.evaluate('fixture.keyboard.down.size')).toBe(0);
      const custom = await page.evaluate(`(() => {
      const costs = { ...fixture.speed.slowPc, tickMs: 6 };
      const speed = { slowPc: costs };
      const picker = fixture.speedPick(document.body, speed);
      const label = picker.selectedOptions[0].text;
      picker.value = 'today';
      picker.dispatchEvent(new Event('change'));
      picker.value = 'custom';
      picker.dispatchEvent(new Event('change'));
      return { label, restored: speed.slowPc === costs };
    })()`);
      expect(custom).toEqual({ label: 'Custom speed', restored: true });
    } finally {
      await browser.close();
    }
  },
  20_000,
);
