// Submit FLAGS at the real DOS prompt and check both its printed reply and its live status.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

declare const axe: typeof import('axe-core');

it.each([
  ['write failure', 'Error writing FLAGS.BAK. Nothing was changed.'],
  ['unreadable storage', 'Error reading FLAGS.BAK. Nothing was changed. Try again.'],
  ['successful backup followed by refusal', 'FLAGS.BAK already exists. Use FLAGS /BACKUP /FORCE to replace it.'],
])(
  'announces backup guard outcomes at the DOS prompt: %s',
  async (outcome, message) => {
    const { page, close } = await editorBrowser(6165);
    try {
      await page.route('**/games/catalog.json', (route) => route.fulfill({ json: [] }));
      await page.goto(new URL('/dos.html?run=dos', page.url()).href);
      const status = page.locator('.dos-status[role="status"][aria-live="polite"]');
      await expect.poll(() => status.textContent(), { timeout: 15000 }).toBe('');
      await page.evaluate(`(async () => {
      const { TextScreen } = await import('/src/retro/text/textScreen.ts');
      const print = TextScreen.prototype.print;
      window.flagsOutput = '';
      TextScreen.prototype.print = function (text, attr) {
        window.flagsOutput += text;
        return print.call(this, text, attr);
      };
    })()`);
      const output = () => page.evaluate<string>('window.flagsOutput');
      const command = async (line: string) => {
        await page.keyboard.type(line);
        await page.keyboard.press('Enter');
      };
      const screen = page.locator('.crt-text');
      await page.clock.install();
      await screen.focus();
      if (outcome === 'write failure') {
        await page.evaluate(() => {
          // eslint-disable-next-line @typescript-eslint/unbound-method -- called on the same store below
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (...args) {
            if (args[1] === 'FLAGSBAK') throw new DOMException('Backup storage full', 'QuotaExceededError');
            return put.apply(this, args);
          };
        });
      } else if (outcome === 'unreadable storage') {
        await page.evaluate(() => {
          // eslint-disable-next-line @typescript-eslint/unbound-method -- called on the same store below
          const get = IDBObjectStore.prototype.get;
          IDBObjectStore.prototype.get = function (key) {
            if (key === 'FLAGSBAK') throw new DOMException('Backup storage unavailable', 'SecurityError');
            return get.call(this, key);
          };
        });
      }
      await command('FLAGS SET BILL 1');
      if (outcome === 'successful backup followed by refusal') {
        await expect.poll(output).toContain('Kept FLAGS.BAK first');
        await page.clock.runFor(200);
        expect(await status.textContent()).toBe('');
        await command('FLAGS /BACKUP');
      }

      await expect.poll(output).toContain(message);
      await expect.poll(() => status.textContent()).toBe(message);
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const live = nodes.filter((n) => n.role?.value === 'status' && n.properties?.some((p) => p.name === 'live' && p.value.value === 'polite'));
      expect(nodes.filter((n) => !n.ignored && n.name?.value === message && live.some((region) => region.nodeId === n.parentId))).toHaveLength(1);
      if (outcome === 'write failure') {
        await page.addScriptTag({ path: '../node_modules/axe-core/axe.min.js' });
        for (const colorScheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme });
          for (const width of [1440, 390]) {
            await page.setViewportSize({ width, height: 812 });
            expect(await status.isVisible()).toBe(true);
            expect(await status.evaluate(async (el) => (await axe.run(el)).violations.map((v) => v.id))).toEqual([]);
          }
        }
      }
      expect(await screen.evaluate((el) => el === document.activeElement)).toBe(true);
      await command('VER');
      await expect.poll(output).toContain('DOS Version 6.22');
      await page.clock.fastForward(30000);
      expect(await status.textContent()).toBe('');
    } finally {
      await close();
    }
  },
  30000,
);
