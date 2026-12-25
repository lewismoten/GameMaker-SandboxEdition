// The first achievement note on a page must reach a screen reader: its live region appears
// empty first, and the note goes in on a later frame (two changes, not one).
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

type Batch = { added: string[]; hostText: string | null; frame: number }[];

it('mounts the live region empty and adds the first note a frame later', async () => {
  const bundle = await build({
    entryPoints: ['src/achievements/toast.ts'],
    bundle: true,
    write: false,
    globalName: 'toast',
    loader: { '.css': 'empty' },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 700 } });
    await page.setContent('<!doctype html><body></body>');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      let frame = 0;
      const tick = () => {
        frame++;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const batches: Batch[] = [];
      new MutationObserver((records) => {
        batches.push(
          records.map((r) => ({
            added: [...r.addedNodes].map((n) => (n instanceof HTMLElement ? n.className : '#text')),
            hostText: document.querySelector('.ach-toasts')?.textContent ?? null,
            frame,
          })),
        );
      }).observe(document.body, { childList: true, subtree: true });
      const show = (window as unknown as { toast: { showUnlock: (id: string) => void } }).toast.showUnlock;
      show('make-walk');
      const host = document.querySelector<HTMLElement>('.ach-toasts');
      const atOnce = {
        role: host?.getAttribute('role'),
        live: host?.getAttribute('aria-live'),
        notes: host?.querySelectorAll('.ach-toast').length,
        text: host?.textContent,
        open: host?.matches(':popover-open'),
      };
      await new Promise((r) => setTimeout(r, 0)); // a task later: still no note before the frame
      const afterTask = host?.querySelectorAll('.ach-toast').length;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const afterFrame = host?.textContent ?? '';
      show('watch-one'); // the region is there now: a later note goes straight in
      const second = host?.querySelectorAll('.ach-toast').length;
      return { atOnce, afterTask, afterFrame, second, batches };
    });
    expect(result.atOnce).toEqual({ role: 'status', live: 'polite', notes: 0, text: ' ', open: true });
    expect(result.afterTask).toBe(0);
    expect(result.afterFrame).toContain('Let the bot play');
    expect(result.second).toBe(2);
    // the region's appearance and its first note are separate mutations, a frame apart
    const [mount, ...rest] = result.batches;
    expect(mount).toEqual([{ added: ['ach-toasts'], hostText: expect.not.stringContaining('Let the bot play') as string, frame: 0 }]);
    const firstNote = rest.flat().find((r) => r.added.includes('ach-toast'));
    expect(firstNote?.frame).toBeGreaterThan(0);
  } finally {
    await browser.close();
  }
}, 30000);
