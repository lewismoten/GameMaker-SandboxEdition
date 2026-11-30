// Loading build notes must preserve the manual's print view before and after the dialog.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('prints the manual, then open notes, then the manual again in one document', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<div class="gmb-print">Manual pages</div>');
    await page.addStyleTag({ content: readFileSync(new URL('./paper.css', import.meta.url), 'utf8') });
    await page.emulateMedia({ media: 'print' });
    const manual = page.locator('.gmb-print');
    expect(await manual.isVisible()).toBe(true);
    await page.addStyleTag({ content: readFileSync(new URL('./kitNotes.css', import.meta.url), 'utf8') });
    await page.evaluate(() => {
      const notes = document.createElement('dialog');
      notes.className = 'kn';
      notes.textContent = 'Build notes';
      document.body.append(notes);
      notes.showModal();
    });
    const notes = page.locator('dialog.kn');
    expect(await notes.isVisible()).toBe(true);
    expect(await manual.isVisible()).toBe(false);
    await notes.evaluate((el: HTMLDialogElement) => el.close());
    expect(await notes.isVisible()).toBe(false);
    expect(await manual.isVisible()).toBe(true);
    await notes.evaluate((el) => el.remove());
    expect(await manual.isVisible()).toBe(true);
  } finally {
    await browser.close();
  }
});
