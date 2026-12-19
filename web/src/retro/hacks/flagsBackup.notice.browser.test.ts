// Submit FLAGS at the real DOS prompt and check both its printed reply and its live status.
import type { Locator, Page } from 'playwright-core';
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

declare const axe: typeof import('axe-core');

async function checkNoticeLayout(page: Page, status: Locator, message: string) {
  await page.addScriptTag({ path: '../node_modules/axe-core/axe.min.js' });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height, fontSize] of [
      [320, 568, '28px'],
      [320, 812, ''],
      [390, 812, ''],
      [1440, 812, ''],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.locator('.dos-page').evaluate((el, size) => (el.style.fontSize = size), fontSize);
      expect(await status.textContent()).toBe(message);
      expect(await status.isVisible()).toBe(true);
      const size = await status.evaluate((el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect();
        return { left, right, top, bottom, width: el.clientWidth, textWidth: el.scrollWidth, height: el.clientHeight, textHeight: el.scrollHeight };
      });
      expect(size.left).toBeGreaterThanOrEqual(0);
      expect(size.right).toBeLessThanOrEqual(width);
      expect.soft(size.top).toBeGreaterThanOrEqual(0);
      expect.soft(size.bottom).toBeLessThanOrEqual(height);
      expect(await page.locator('.dos-stage').evaluate((el) => el.clientHeight)).toBeGreaterThan(0);
      expect.soft(size.textWidth, `${width}px ${colorScheme}`).toBeLessThanOrEqual(size.width);
      expect(size.textHeight).toBeLessThanOrEqual(size.height);
      expect(await status.evaluate(async (el) => (await axe.run(el)).violations.map((v) => v.id))).toEqual([]);
    }
  }
}

it.each([
  ['write failure', 'Error writing FLAGS.BAK. Nothing was changed.'],
  ['unreadable storage', 'Error reading FLAGS.BAK. Nothing was changed. Try again.'],
  ['successful backup followed by refusal', 'FLAGS.BAK already exists. Use FLAGS /BACKUP /FORCE to replace it.'],
  ['unusable backup', 'No usable FLAGS.BAK. Use FLAGS /BACKUP /FORCE to replace it.'],
  ['unreadable backup listing', 'FLAGS.BAK exists but is unreadable. FLAGS /BACKUP /FORCE replaces it.'],
  ['unreadable backup restore', 'FLAGS.BAK exists but is unreadable. FLAGS /BACKUP /FORCE replaces it.'],
  ['missing backup restore', 'No usable FLAGS.BAK. Make one with FLAGS /BACKUP.'],
])(
  'announces backup guard outcomes at the DOS prompt: %s',
  async (outcome, message) => {
    const { page, close } = await editorBrowser(undefined, { hasTouch: true, isMobile: true, viewport: { width: 320, height: 812 } });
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
      const keys = page.locator('summary[aria-label="On-screen keys"]');
      const restore = outcome === 'missing backup restore' || outcome === 'unreadable backup restore';
      if (outcome.startsWith('unreadable backup'))
        await page.evaluate("import('/src/retro/hacks/flagsBackup.ts').then(m => m.writeBak(' '.repeat(2 * 1024 * 1024)))");
      if (outcome === 'successful backup followed by refusal') {
        const sendBackup = async () => {
          await page.getByLabel('Type', { exact: true }).fill('FLAGS /BACKUP');
          await page.getByRole('button', { name: 'Send + Enter' }).tap();
        };
        await keys.tap();
        await sendBackup();
        await expect.poll(output, { timeout: 5000 }).toContain('Saved C:\\DOS\\FLAGS.BAK');
        await page.clock.runFor(200);
        expect(await status.textContent()).toBe('');
        await sendBackup();
      } else if (restore) {
        await page.emulateMedia({ colorScheme: 'dark' });
        await keys.tap();
        await page.getByLabel('Type', { exact: true }).fill('FLAGS /RESTORE');
        await page.getByRole('button', { name: 'Send + Enter' }).tap();
      } else if (outcome === 'unreadable backup listing') {
        await page.emulateMedia({ colorScheme: 'light' });
        await command('FLAGS');
      } else {
        if (outcome === 'unusable backup') await page.evaluate("import('/src/retro/hacks/flagsBackup.ts').then(m => m.writeBak('invalid backup'))");
        await command('FLAGS SET BILL 1');
      }

      await expect.poll(output, { timeout: 5000 }).toContain(message);
      expect((await output()).split(message)).toHaveLength(2);
      await expect.poll(() => status.textContent()).toBe(message);
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const live = nodes.filter((n) => n.role?.value === 'status' && n.properties?.some((p) => p.name === 'live' && p.value.value === 'polite'));
      expect(nodes.filter((n) => !n.ignored && n.name?.value === message && live.some((region) => region.nodeId === n.parentId))).toHaveLength(1);
      expect(await screen.evaluate((el) => el === document.activeElement)).toBe(true);
      const usedKeys = outcome === 'successful backup followed by refusal' || restore;
      if (usedKeys) {
        await keys.tap();
        await screen.focus();
      }
      await checkNoticeLayout(page, status, message);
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
