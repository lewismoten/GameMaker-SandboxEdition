// Do a tall dialog's title, Close and primary button stay in view on a desktop window? Opens each dialog of
// `dialogsFitScenes.ts` (the three long ones by default) at 1440x900, light and dark, scrolls the dialog and every
// scrolling area inside it to the bottom, then checks the Close button and any primary button are fully inside the
// viewport and not covered. Starts its own Vite (never 5173) through perfLib, or --url / --dist.
// Usage: npx vite-node scripts/dialogsDesktop.ts [-- --only id,id] [--port 5195] [--out dir]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { arg, launch, target } from './perfLib';
import { assertTheme, forceTheme } from './forceTheme';
import { scenes } from './dialogsFitScenes';

const only = (arg('only') ?? 'optimize,before-you-upload,transcript').split(',').filter(Boolean);
if (only.some((id) => !scenes.some((s) => s.id === id))) throw new Error('Unknown --only dialog ID.');
const out = arg('out') ? resolve(arg('out') as string) : undefined;
if (out) mkdirSync(out, { recursive: true });

const srv = await target(5195);
const browser = await launch();
let failures = 0;
try {
  for (const theme of ['light', 'dark'] as const)
    for (const scene of scenes.filter((s) => only.includes(s.id))) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: theme });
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
          const inView = (el: HTMLElement | null, what: string) => {
            if (!el) return;
            const b = el.getBoundingClientRect();
            if (b.top < 0 || b.left < 0 || b.bottom > innerHeight || b.right > innerWidth)
              return problems.push(`${what} at ${Math.round(b.left)},${Math.round(b.top)}-${Math.round(b.right)},${Math.round(b.bottom)}`);
            const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            if (!hit || !(hit === el || el.contains(hit))) problems.push(`${what} is covered`);
          };
          inView(dlg.querySelector('.modal-close'), 'Close');
          inView(dlg.querySelector('.buttons .primary'), 'primary button');
          const scrolled = [dlg, ...dlg.querySelectorAll<HTMLElement>('*')]
            .filter((el) => el.scrollTop > 0 && /(auto|scroll)/.test(getComputedStyle(el).overflowY))
            .map((el) => el.className || el.tagName);
          return { problems, scrolled, dialogScrolls: dlg.scrollTop > 0 };
        });
        if (r.dialogScrolls) r.problems.push('the whole dialog scrolls');
        if (out) await page.screenshot({ path: `${out}/${scene.id}-1440x900-${theme}.png` });
        if (r.problems.length) failures++;
        console.log(
          `${r.problems.length ? 'FAIL' : 'PASS'} ${scene.id} ${theme}${r.problems.length ? ': ' + r.problems.join('; ') : ''} (scrolled: ${r.scrolled.join(', ') || 'nothing'})`,
        );
      } catch (e) {
        failures++;
        console.log(`FAIL ${scene.id} ${theme}: ${(e as Error).message.split('\n')[0]}`);
      } finally {
        await ctx.close();
      }
    }
} finally {
  await browser.close();
  srv.stop();
}
process.exit(failures ? 1 : 0);
