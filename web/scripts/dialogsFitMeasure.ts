// What dialogsFit.ts and dialogsSweep.ts measure in an open dialog: the box against the visual viewport, scrolling inside, reachable buttons.
import type { Page } from 'playwright-core';

export interface Measure {
  open: boolean;
  problems: string[];
}

/** Measured in the page: the topmost open dialog against the visual viewport. */
export async function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const dlgs = [...document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"]')].filter((d) => d.offsetWidth > 0);
    const dlg = dlgs[dlgs.length - 1];
    if (!dlg) return { open: false, problems: ['no dialog opened'] };
    const vv = window.visualViewport;
    const vw = vv?.width ?? innerWidth;
    const vh = vv?.height ?? innerHeight;
    const problems: string[] = [];
    const labelledBy = (dlg.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
    const dialogName =
      dlg.getAttribute('aria-label')?.trim() ||
      labelledBy
        .map((id) => document.getElementById(id)?.textContent?.trim())
        .filter(Boolean)
        .join(' ') ||
      dlg.getAttribute('title')?.trim();
    if (!dialogName) problems.push('dialog has no accessible name');
    const b = dlg.getBoundingClientRect();
    const over = (n: number) => Math.round(n);
    if (b.top < -1 || b.left < -1 || b.bottom > vh + 1 || b.right > vw + 1)
      problems.push(`box ${over(b.width)}x${over(b.height)} at ${over(b.left)},${over(b.top)} leaves ${over(vw)}x${over(vh)}`);
    // internal scroll: the dialog itself, then any descendant that scrolls
    const checkScroll = (el: HTMLElement, name: string, allowVertical: boolean) => {
      const cs = getComputedStyle(el);
      // a list area marked data-list-axis="x" (a row of chips, Saves and scores) may scroll sideways if its chosen item is in view
      if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        const sideways = allowVertical && el.dataset.listAxis === 'x';
        problems.push(`${name} scrolls sideways (${el.scrollWidth} in ${el.clientWidth})${sideways ? ' [allowed list]' : ''}`);
        const on = sideways ? el.querySelector<HTMLElement>('[aria-current]:not([aria-current="false"])')?.getBoundingClientRect() : undefined;
        const box = el.getBoundingClientRect();
        if (on && (on.left < box.left - 1 || on.right > box.right + 1)) problems.push(`${name} hides its chosen item off to the side`);
      }
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1)
        problems.push(`${name} scrolls vertically (${el.scrollHeight} in ${el.clientHeight})${allowVertical ? ' [allowed list]' : ''}`);
    };
    const name = (el: HTMLElement) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}`;
    checkScroll(dlg, 'dialog', false);
    for (const el of dlg.querySelectorAll<HTMLElement>('*'))
      if (el.offsetWidth > 0 && el.tagName !== 'TEXTAREA' && el.tagName !== 'PRE') checkScroll(el, name(el), el.dataset.listArea !== undefined);
    const de = document.documentElement;
    if (de.scrollWidth > vw + 1) problems.push(`page scrolls sideways (${de.scrollWidth} in ${Math.round(vw)})`);
    // the close and primary buttons are visible and not covered
    const visible = (el: HTMLElement, what: string) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return problems.push(`${what} has no box`);
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx > vw || cy > vh) return problems.push(`${what} is off screen`);
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || !(el === hit || el.contains(hit) || hit.contains(el))) problems.push(`${what} is covered or scrolled out of view`);
    };
    const close = dlg.querySelector<HTMLElement>('.modal-close, [aria-label="Close"], button[aria-label^="Close"]');
    if (close) visible(close, 'close button');
    else {
      const any = [...dlg.querySelectorAll<HTMLElement>('button')].find((x) =>
        /^(close|done|ok|cancel|got it|back|go to game-maker)/i.test((x.textContent ?? '').trim()),
      );
      if (any) visible(any, `"${any.textContent?.trim()}" button`);
      else problems.push('no close button found');
    }
    const shown = (q: string) =>
      [...dlg.querySelectorAll<HTMLElement>(q)].filter((x) => {
        if (!x.offsetWidth || getComputedStyle(x).visibility === 'hidden') return false;
        const folded = x.closest('details:not([open])');
        return !folded || !!folded.querySelector(':scope > summary')?.contains(x);
      });
    for (const control of shown('button, input:not([type="hidden"]), select, textarea, summary, [role="button"]')) {
      if (control.matches(':disabled')) continue;
      const labelTarget = control.matches('input[type="checkbox"], input[type="radio"]') ? (control as HTMLInputElement).labels?.[0] : undefined;
      const controlRect = control.getBoundingClientRect();
      const target = controlRect.width >= 24 && controlRect.height >= 24 ? control : (labelTarget ?? control);
      const rect = target.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 24) {
        const label = (control.getAttribute('aria-label') || control.getAttribute('title') || control.textContent || control.tagName).trim().slice(0, 50);
        problems.push(`target "${label}" is ${over(rect.width)}x${over(rect.height)} (minimum 24x24)`);
      }
    }
    const prim = shown('button[type="submit"], button.primary, button.go')[0] ?? shown('.buttons button').pop() ?? null;
    if (prim && prim !== close) visible(prim, `primary button "${(prim.textContent ?? '').trim().slice(0, 20)}"`);
    return { open: true, problems };
  });
}
