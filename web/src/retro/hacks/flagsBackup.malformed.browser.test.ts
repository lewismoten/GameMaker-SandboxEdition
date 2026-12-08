// A malformed field in FLAGS.BAK must never authorize a restore or a change at the DOS prompt.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

declare global {
  interface Window {
    flagsMalformed: typeof import('./flagsBackup') & typeof import('../../achievements/store') & typeof import('../../project/storage');
    flagsTranscript: string;
  }
}

it.each(['bill', 'ach'])(
  'preserves persisted progress when the backup has a malformed %s field',
  async (field) => {
    const { page, close } = await editorBrowser(6176);
    try {
      await page.route('**/games/catalog.json', (route) => route.fulfill({ json: [] }));
      await page.goto(new URL('/dos.html?run=dos', page.url()).href);
      const connect = () =>
        page.evaluate(`(async () => {
      window.flagsMalformed = Object.assign({}, await import('/src/retro/hacks/flagsBackup.ts'),
        await import('/src/achievements/store.ts'), await import('/src/project/storage.ts'));
      window.flagsTranscript = '';
      const { TextScreen } = await import('/src/retro/text/textScreen.ts');
      const print = TextScreen.prototype.print;
      TextScreen.prototype.print = function (text, attr) {
        window.flagsTranscript += text;
        return print.call(this, text, attr);
      };
    })()`);
      await connect();
      const command = async (line: string) => {
        await page.locator('.crt-text').focus();
        await page.evaluate(() => {
          window.flagsTranscript = '';
        });
        await page.keyboard.type(line);
        await page.keyboard.press('Enter');
        const output = () => page.evaluate(() => window.flagsTranscript);
        await expect.poll(output, { timeout: 10000 }).toMatch(/C:\\>$/);
        return output();
      };

      await page.evaluate(async () => {
        localStorage.setItem('gm-hint-phone-bill', '60000');
        await window.flagsMalformed.replaceAchievements({ unlocked: { 'desk-achieve': 11 }, progress: {}, sets: {} });
      });
      expect(await command('FLAGS /BACKUP /FORCE')).toContain('Saved C:\\DOS\\FLAGS.BAK');
      const damaged = await page.evaluate(async (field) => {
        const api = window.flagsMalformed;
        const [header, body] = (await api.readBak())!.split('\r\n');
        const bak = JSON.parse(body);
        if (field === 'bill') bak.local['gm-hint-phone-bill'] = 120000;
        else bak.ach = [];
        const text = header + '\r\n' + JSON.stringify(bak) + '\r\n';
        await api.writeBak(text);
        // Mail sent since the backup must also survive a refused restore.
        localStorage.setItem('gm-reg-mail', '{}');
        return text;
      }, field);

      const listing = await command('FLAGS');
      const restore = await command('FLAGS /RESTORE');
      await page.reload();
      await connect();
      const persisted = await page.evaluate(async () => {
        const api = window.flagsMalformed;
        const record = api.parseRecord((await api.readSaveData(api.SAVE_ID))[api.FILE]);
        return {
          bill: localStorage.getItem('gm-hint-phone-bill'),
          badge: record.unlocked['desk-achieve'],
          mail: localStorage.getItem('gm-reg-mail'),
          backup: await api.readBak(),
        };
      });
      const advice = 'FLAGS.BAK exists but is unreadable. FLAGS /BACKUP /FORCE replaces it.';
      expect.soft(listing).toContain(advice);
      expect.soft(restore).toContain(advice);
      expect.soft(persisted.bill).toBe('60000');
      expect.soft(persisted.badge).toBe(11);
      expect(persisted.mail).toBe('{}');
      expect(persisted.backup).toBe(damaged);
      expect(await command('FLAGS SET BILL 2')).toContain('No usable FLAGS.BAK. Use FLAGS /BACKUP /FORCE to replace it.');
      expect(await page.evaluate(() => localStorage.getItem('gm-hint-phone-bill'))).toBe('60000');
    } finally {
      await close();
    }
  },
  30000,
);
