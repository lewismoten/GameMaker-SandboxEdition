// Browser checks for achievement navigation and restored badge dates.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../test/editorBrowser';

it('keeps the focused achievement tab inside the strip after End, a record refresh, and Home at 320px', async () => {
  const fixture = await editorBrowser();
  const { page } = fixture;
  try {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate("import('/src/achievements/page.ts').then(m => m.renderAchievements(document.querySelector('#host')))");
    await page.getByRole('tab', { name: /Making games/ }).focus();
    const expectVisibleFocus = async (title: string) => {
      const focused = page.locator('[role="tab"]:focus');
      expect(await focused.textContent()).toContain(title);
      const tab = await focused.boundingBox();
      const strip = await page.getByRole('tablist').boundingBox();
      // Scroll offsets round to pixels while layout bounds can be fractional.
      expect(Math.round(tab!.x)).toBeGreaterThanOrEqual(Math.round(strip!.x));
      expect(Math.round(tab!.x + tab!.width)).toBeLessThanOrEqual(Math.round(strip!.x + strip!.width));
    };
    await page.keyboard.press('End');
    await expectVisibleFocus('Found it');

    const oldStrip = await page.getByRole('tablist').elementHandle();
    await page.evaluate(() => window.dispatchEvent(new Event('gm-achievements-changed')));
    await page.waitForFunction((strip) => !strip.isConnected, oldStrip);
    await expectVisibleFocus('Found it');

    await page.keyboard.press('Home');
    await expectVisibleFocus('Making games');
  } finally {
    await fixture.close();
  }
}, 30_000);

it.each([9_000_000_000_000_000, 0])(
  'keeps restored badges dated %s earned on their cards and in their details, while absent badges stay locked',
  async (at) => {
    const { page, close } = await editorBrowser(undefined, { timezoneId: 'America/New_York' });
    try {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const output = await page.evaluate(`(async () => {
      const { writeBak } = await import('/src/retro/hacks/flagsBackup.ts');
      const { runFlags } = await import('/src/retro/hacks/flags.ts');
      const at = ${at};
      const ach = { unlocked: { 'desk-achieve': at, 'desk-power': Date.parse('1994-12-08T12:00:00-05:00') } };
      await writeBak('FLAGS.BAK 1\\r\\n' + JSON.stringify({ at, local: {}, ach }));
      let output = '';
      await runFlags({ screen: { print(text) { output += text; } } }, ['/RESTORE']);
      return output;
    })()`);
      expect(output).toContain(at === 0 ? 'Restored from FLAGS.BAK (' : 'Restored from FLAGS.BAK (unknown date)');

      await page.reload();
      const flags = await page.evaluate<{ count: string; unlocked: Record<string, number> }>(`(async () => {
      const { ITEMS } = await import('/src/retro/hacks/flagsItems.ts');
      const { loadAchievements } = await import('/src/achievements/store.ts');
      const record = await loadAchievements();
      return { count: await ITEMS.find(item => item.id === 'ACH').show(), unlocked: record.unlocked };
    })()`);
      expect(flags.count).toMatch(/^2 of \d+ earned/);
      expect(flags.unlocked['desk-achieve']).toBe(at);
      expect(Object.hasOwn(flags.unlocked, 'desk-gm')).toBe(false);
      await page.evaluate("import('/src/achievements/page.ts').then(m => m.renderAchievements(document.querySelector('#host')))");
      await page.getByRole('tab', { name: /The 1994 desk/ }).click();
      await page.getByRole('button', { name: 'Show dates' }).click();
      expect(errors).toEqual([]);
      expect(await page.locator('.ach-count').textContent()).toMatch(/^2 of /);
      expect(await page.locator('.ach-summary strong').textContent()).toMatch(/^2 of /);
      expect(await page.getByRole('tab', { name: /The 1994 desk/ }).textContent()).toMatch(/2 of /);
      const restored = page.locator('.ach-card.is-done[data-id="desk-achieve"]');
      expect(await restored.locator('.ach-when').textContent()).toContain(at === 0 ? 'Unlocked Dec 31, 1969' : 'Date unknown');
      expect(await restored.locator('time').count()).toBe(at === 0 ? 1 : 0);
      if (at === 0) expect(await restored.locator('time').getAttribute('datetime')).toBe('1970-01-01T00:00:00.000Z');
      await restored.click();
      const dialog = page.getByRole('dialog');
      expect(await dialog.locator('.ach-dlg-status').textContent()).toBe(at === 0 ? 'Unlocked December 31, 1969' : 'Unlocked, date unknown');
      expect(await dialog.locator('time').count()).toBe(at === 0 ? 1 : 0);
      await dialog.getByRole('button', { name: 'Close' }).click();

      const known = page.locator('.ach-card.is-done[data-id="desk-power"]');
      const iso = '1994-12-08T17:00:00.000Z';
      expect(await known.locator('time').getAttribute('datetime')).toBe(iso);
      expect(await known.locator('time').textContent()).toBe('Unlocked Dec 8, 1994');
      await known.click();
      expect(await dialog.locator('time').getAttribute('datetime')).toBe(iso);
      expect(await dialog.locator('.ach-dlg-status').textContent()).toBe('Unlocked December 8, 1994');
      await dialog.getByRole('button', { name: 'Close' }).click();
      const absent = page.locator('.ach-card[data-id="desk-gm"]');
      expect(await absent.getAttribute('class')).not.toContain('is-done');
      expect(await absent.textContent()).toContain('Locked.');
      expect(await absent.locator('.ach-when').count()).toBe(0);
      await absent.click();
      expect(await dialog.locator('.ach-dlg-status').textContent()).toBe('Not yet unlocked');
      await dialog.getByRole('button', { name: 'Close' }).click();
      await page.getByRole('button', { name: 'Hide unearned' }).click();
      expect(await page.locator('.ach-card').count()).toBe(2);
      expect(await page.locator('.ach-card[data-id="desk-achieve"]').count()).toBe(1);
      await page.locator('.ach-card[data-id="desk-achieve"]').click();
      expect(await dialog.locator('.ach-dlg-status').textContent()).toContain('Unlocked');
      if (at === 0) {
        const dos = await page.evaluate<{ rows: string[]; unlocked: Record<string, number> }>(`(async () => {
          const { runAchieveExe } = await import('/src/achievements/achieveExe.ts');
          const { ACHIEVEMENTS } = await import('/src/achievements/catalog.ts');
          const { loadAchievements, achievementsWritten } = await import('/src/achievements/store.ts');
          const desk = ACHIEVEMENTS.filter(a => a.category === 'desk');
          const keys = ['ArrowRight', 'ArrowRight', 'ArrowRight', ...Array(desk.findIndex(a => a.id === 'desk-achieve')).fill('ArrowDown'), 'Escape'];
          const rows = {};
          await runAchieveExe({ screen: {
            gameMakerColors() {}, fill() {}, window() {}, resetPalette() {}, clear() {},
            write(x, y, attr, text) { rows[y] = text; }
          }, keys: { async next() { return { key: keys.shift() }; } } });
          await achievementsWritten();
          return { rows: Object.values(rows), unlocked: (await loadAchievements()).unlocked };
        })()`);
        expect(dos.rows.join('\n')).toContain('Unlocked 12-31-69');
        expect(dos.rows.join('\n')).toMatch(/The 1994 desk: 2 of /);
        expect(dos.rows.join('\n')).toMatch(/In all: 2 of /);
        expect(dos.unlocked['desk-achieve']).toBe(0);
        expect(Object.hasOwn(dos.unlocked, 'desk-gm')).toBe(false);
      }
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  },
  30_000,
);
