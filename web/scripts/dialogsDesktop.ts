// Do a tall dialog's title, Close and primary buttons stay in view on a desktop window? Opens each dialog of
// `dialogsFitScenes.ts` (the long ones by default) at 1440x900, 1280x600 and 1024x560, light and dark, scrolls the
// dialog and every scrolling area inside it to the bottom, then checks the Close button is fully inside the viewport
// and not covered. Each visible primary button is checked too: one in a fixed part of the dialog against the
// viewport, one inside a scrolling area after scrolling it into view, against that area's box (which must itself be
// in the viewport). A dialog with no primary button says so on its line instead of passing silently.
// Starts its own Vite (never 5173) through perfLib, or --url / --dist.
// Usage: npx vite-node scripts/dialogsDesktop.ts [-- --only id,id] [--size 1440x900,1280x600] [--port 5195] [--out dir]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { arg, launch, target } from './perfLib';
import { assertTheme, forceTheme } from './forceTheme';
import { scenes } from './dialogsFitScenes';

const only = (arg('only') ?? 'optimize,before-you-upload,transcript,transcript-honors').split(',').filter(Boolean);
if (only.some((id) => !scenes.some((s) => s.id === id))) throw new Error('Unknown --only dialog ID.');
const sizes = (arg('size') ?? '1440x900,1280x600,1024x560').split(',').map((v) => {
  const m = /^(\d+)x(\d+)$/.exec(v.trim());
  if (!m) throw new Error(`--size wants WIDTHxHEIGHT, got "${v}".`);
  return { width: Number(m[1]), height: Number(m[2]) };
});
const out = arg('out') ? resolve(arg('out') as string) : undefined;
if (out) mkdirSync(out, { recursive: true });

const srv = await target(5195);
const browser = await launch();
let failures = 0;
try {
  for (const size of sizes)
    for (const theme of ['light', 'dark'] as const)
      for (const scene of scenes.filter((s) => only.includes(s.id))) {
        const label = `${scene.id} ${size.width}x${size.height} ${theme}`;
        const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, colorScheme: theme });
        await forceTheme(ctx, theme);
        await ctx.addInitScript(() => localStorage.setItem('gm-ui', 'modern'));
        const page = await ctx.newPage();
        try {
          await page.goto(srv.base + (scene.route ?? '/#/'));
          await scene.open(page);
          await page.waitForSelector('dialog[open]', { timeout: 4000 });
          await page.waitForTimeout(scene.settle ?? 400);
          await assertTheme(page, theme);
          const r = await page.evaluate(() => {
            const dlgs = [...document.querySelectorAll<HTMLElement>('dialog[open]')];
            const dlg = dlgs[dlgs.length - 1];
            // to the bottom: the dialog and everything in it that scrolls
            for (const el of [dlg, ...dlg.querySelectorAll<HTMLElement>('*')]) if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
            const problems: string[] = [];
            const fmt = (b: DOMRect) => `${Math.round(b.left)},${Math.round(b.top)}-${Math.round(b.right)},${Math.round(b.bottom)}`;
            const viewport = new DOMRect(0, 0, innerWidth, innerHeight);
            const inside = (b: DOMRect, box: DOMRect) =>
              b.top >= box.top - 0.5 && b.left >= box.left - 0.5 && b.bottom <= box.bottom + 0.5 && b.right <= box.right + 0.5;
            const uncovered = (el: HTMLElement, what: string) => {
              const b = el.getBoundingClientRect();
              const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
              if (!hit || !(hit === el || el.contains(hit))) problems.push(`${what} is covered`);
            };
            const scrollsY = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY);
            const close = dlg.querySelector<HTMLElement>('.modal-close');
            if (!close) problems.push('no Close button found');
            else if (!inside(close.getBoundingClientRect(), viewport)) problems.push(`Close at ${fmt(close.getBoundingClientRect())}`);
            else uncovered(close, 'Close');
            // every visible primary button, wherever it sits in the dialog
            const primaries = [...dlg.querySelectorAll<HTMLElement>(':is(button, a, [role="button"]).primary')].filter((el) => el.getClientRects().length > 0);
            const primary: string[] = [];
            for (const el of primaries) {
              const what = `primary “${(el.textContent ?? '').trim().slice(0, 40)}”`;
              let area: HTMLElement | null = null;
              for (let a = el.parentElement; a && a !== dlg; a = a.parentElement)
                if (scrollsY(a)) {
                  area = a;
                  break;
                }
              if (area) {
                // in a scrolling area: reachable means it fits that area's box once scrolled to, and the area is on screen
                el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                const box = area.getBoundingClientRect();
                const b = el.getBoundingClientRect();
                if (!inside(box, viewport)) problems.push(`${what}'s scrolling area at ${fmt(box)} leaves the viewport`);
                else if (!inside(b, box)) problems.push(`${what} at ${fmt(b)} does not fit its scrolling area ${fmt(box)}`);
                else uncovered(el, what);
                primary.push(`${what} in a scrolling area`);
              } else {
                const b = el.getBoundingClientRect();
                if (!inside(b, viewport)) problems.push(`${what} at ${fmt(b)}`);
                else uncovered(el, what);
                primary.push(`${what} fixed`);
              }
            }
            const scrolled = [dlg, ...dlg.querySelectorAll<HTMLElement>('*')]
              .filter((el) => el.scrollTop > 0 && /(auto|scroll)/.test(getComputedStyle(el).overflowY))
              .map((el) => el.className || el.tagName);
            return { problems, scrolled, primary, dialogScrolls: dlg.scrollTop > 0 };
          });
          if (r.dialogScrolls) r.problems.push('the whole dialog scrolls');
          if (out) await page.screenshot({ path: `${out}/${scene.id}-${size.width}x${size.height}-${theme}.png` });
          if (r.problems.length) failures++;
          const checked = r.primary.length ? `checked ${r.primary.join(', ')}` : 'info: no primary button in this dialog, only Close checked';
          console.log(
            `${r.problems.length ? 'FAIL' : 'PASS'} ${label}${r.problems.length ? ': ' + r.problems.join('; ') : ''} (${checked}; scrolled: ${r.scrolled.join(', ') || 'nothing'})`,
          );
        } catch (e) {
          failures++;
          console.log(`FAIL ${label}: ${(e as Error).message.split('\n')[0]}`);
        } finally {
          await ctx.close();
        }
      }
} finally {
  await browser.close();
  srv.stop();
}
process.exit(failures ? 1 : 0);
