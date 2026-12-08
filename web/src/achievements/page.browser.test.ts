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

it('keeps restored badges earned and shows known and unknown unlock dates on their cards and in their details', async () => {
  const { page, close } = await editorBrowser(undefined, { timezoneId: 'America/New_York' });
  try {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const output = await page.evaluate(`(async () => {
      const { writeBak } = await import('/src/retro/hacks/flagsBackup.ts');
      const { runFlags } = await import('/src/retro/hacks/flags.ts');
      const at = 9_000_000_000_000_000;
      const ach = { unlocked: { 'desk-achieve': at, 'desk-power': Date.parse('1994-12-08T12:00:00-05:00') } };
      await writeBak('FLAGS.BAK 1\\r\\n' + JSON.stringify({ at, local: {}, ach }));
      let output = '';
      await runFlags({ screen: { print(text) { output += text; } } }, ['/RESTORE']);
      return output;
    })()`);
    expect(output).toContain('Restored from FLAGS.BAK (unknown date)');

    await page.reload();
    await page.evaluate("import('/src/achievements/page.ts').then(m => m.renderAchievements(document.querySelector('#host')))");
    await page.getByRole('tab', { name: /The 1994 desk/ }).click();
    await page.getByRole('button', { name: 'Show dates' }).click();
    expect(errors).toEqual([]);
    expect(await page.locator('.ach-count').textContent()).toMatch(/^2 of /);
    const unknown = page.locator('.ach-card.is-done[data-id="desk-achieve"]');
    expect(await unknown.locator('.ach-when').textContent()).toContain('Date unknown');
    expect(await unknown.locator('time').count()).toBe(0);
    await unknown.click();
    const dialog = page.getByRole('dialog');
    expect(await dialog.locator('.ach-dlg-status').textContent()).toBe('Unlocked, date unknown');
    expect(await dialog.locator('time').count()).toBe(0);
    await dialog.getByRole('button', { name: 'Close' }).click();

    const known = page.locator('.ach-card.is-done[data-id="desk-power"]');
    const iso = '1994-12-08T17:00:00.000Z';
    expect(await known.locator('time').getAttribute('datetime')).toBe(iso);
    expect(await known.locator('time').textContent()).toBe('Unlocked Dec 8, 1994');
    await known.click();
    expect(await dialog.locator('time').getAttribute('datetime')).toBe(iso);
    expect(await dialog.locator('.ach-dlg-status').textContent()).toBe('Unlocked December 8, 1994');
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
}, 30_000);
