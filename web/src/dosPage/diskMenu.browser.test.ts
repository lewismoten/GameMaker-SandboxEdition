// Escape dismisses one native dialog at a time and returns focus to its opener.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../test/editorBrowser';

it('returns focus through a nested dialog and the DOS disk list on consecutive Escapes', async () => {
  const { page, close } = await editorBrowser();
  try {
    await page.route('**/games/catalog.json', (route) => route.fulfill({ json: [] }));
    await page.evaluate(`(async () => {
      const { diskMenu } = await import('/src/dosPage/diskMenu.ts');
      document.body.append(diskMenu({}).button);
    })()`);
    const disks = page.getByRole('button', { name: 'Disks', exact: true });
    await disks.click();
    const diskList = page.getByRole('dialog', { name: 'Disks' });
    await diskList.evaluate((outer) => {
      const opener = document.createElement('button');
      opener.textContent = 'Disk details';
      const inner = document.createElement('dialog');
      const field = document.createElement('input');
      inner.append(field);
      outer.append(opener, inner);
      opener.onclick = () => inner.showModal();
    });
    const details = diskList.getByRole('button', { name: 'Disk details' });
    await details.click();
    expect(await page.locator('dialog:modal').count()).toBe(2);
    expect(await page.locator('dialog:modal dialog:modal input:focus').count()).toBe(1);
    const pageKeys = await page.evaluateHandle(() => {
      const keys: string[] = [];
      document.addEventListener('keydown', (event) => keys.push(event.key));
      return keys;
    });

    await page.keyboard.press('Escape');
    await expect.poll(() => page.locator('dialog:modal').count()).toBe(1);
    expect(await diskList.isVisible()).toBe(true);
    expect(await details.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await pageKeys.jsonValue()).toEqual(['Escape']);

    await page.keyboard.press('Escape');
    await expect.poll(() => page.locator('dialog:modal').count()).toBe(0);
    expect(await disks.evaluate((el) => el === document.activeElement)).toBe(true);
    // The disk list consumes its own Escape before it reaches page-level keyboard controls.
    expect(await pageKeys.jsonValue()).toEqual(['Escape']);
  } finally {
    await close();
  }
});
