// A rejected FLAGS.BAK deletion must report the file and keep the same DOS prompt alive.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';
import type { TextScreen } from '../text/textScreen';

declare global {
  interface Window {
    flagsDelete: typeof import('./flagsBackup') & { screen: TextScreen; loopError?: string; deleteWrites: number };
  }
}

it('reports a failed DEL and accepts VER in the same shell loop', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.route('**/games/catalog.json', (route) => route.fulfill({ json: [] }));
    await page.route('**/dos.html?run=dos', async (route) => {
      const response = await route.fetch();
      const html = (await response.text()).replace(
        '<script type="module" src="/src/dosPage/dosPage.ts"></script>',
        `<script type="module">
          import { Shell } from '/src/retro/dos/shell.ts';
          import * as backup from '/src/retro/hacks/flagsBackup.ts';
          const loop = Shell.prototype.loop;
          Shell.prototype.loop = function () {
            window.flagsDelete = { ...backup, screen: this.host.screen, deleteWrites: 0 };
            const running = loop.call(this);
            running.catch(error => { window.flagsDelete.loopError = error.name; });
            return running;
          };
          await import('/src/dosPage/dosPage.ts');
        </script>`,
      );
      await route.fulfill({ response, body: html });
    });
    await page.goto(new URL('/dos.html?run=dos', page.url()).href);
    const output = () => page.evaluate(() => Array.from(window.flagsDelete?.screen.chars ?? [], (c) => String.fromCharCode(c)).join(''));
    await expect.poll(output, { timeout: 15000 }).toContain('C:\\>');
    await page.locator('.crt canvas').first().focus();
    await page.keyboard.type('FLAGS /BACKUP');
    await page.keyboard.press('Enter');
    await expect.poll(output).toContain('Saved C:\\DOS\\FLAGS.BAK.');
    const previous = await page.evaluate(() => window.flagsDelete.readBak());
    expect(previous).toBeTruthy();

    await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its original receiver below
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...values) {
        if (values[1] === 'FLAGSBAK' && values[0] === '') {
          window.flagsDelete.deleteWrites++;
          throw new DOMException('Injected delete failure', 'QuotaExceededError');
        }
        return put.apply(this, values);
      };
    });
    await page.keyboard.type('DEL C:\\DOS\\FLAGS.BAK');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.flagsDelete.deleteWrites)).toBe(1);
    // Wait for the command to finish, whether it returns a prompt or rejects the loop.
    await expect
      .poll(async () => (await output()).includes('Unable to delete FLAGS.BAK') || !!(await page.evaluate(() => window.flagsDelete.loopError)))
      .toBe(true);
    expect(await page.evaluate(() => window.flagsDelete.readBak())).toBe(previous);
    expect(await page.evaluate(async () => (await window.flagsDelete.flagsBakNodes()).map((node) => node.name))).toEqual(['FLAGS.BAK']);

    await page.keyboard.type('VER');
    await page.keyboard.press('Enter');
    await expect.poll(output).toContain('DOS Version 6.22');
    expect(await output()).toContain('Unable to delete FLAGS.BAK');
    expect(await page.evaluate(() => window.flagsDelete.loopError)).toBeUndefined();
  } finally {
    await close();
  }
}, 30000);
