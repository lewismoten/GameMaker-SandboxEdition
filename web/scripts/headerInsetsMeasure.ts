// What menusFit.ts measures in the header under a phone's safe-area insets (a notch, rounded corners, the home
// indicator): every visible link, button and menu summary in it lies fully outside the inset bands. The insets
// themselves come from Chromium's Emulation.setSafeAreaInsetsOverride (setInsets), so env(safe-area-inset-*) is real.
import type { Page } from 'playwright-core';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Makes env(safe-area-inset-*) report `insets` in this page (and after it navigates). */
export async function setInsets(page: Page, insets: Insets): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
}

/** Problems with controls inside `selector` that sit under an inset; empty when every one clears them. */
export async function measureInsets(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((selector) => {
    const root = document.querySelector<HTMLElement>(selector);
    if (!root || !root.offsetWidth) return [`nothing visible at ${selector}`];
    // the insets as the page's CSS sees them
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.append(probe);
    const cs = getComputedStyle(probe);
    const inset = {
      top: parseFloat(cs.paddingTop),
      right: parseFloat(cs.paddingRight),
      bottom: parseFloat(cs.paddingBottom),
      left: parseFloat(cs.paddingLeft),
    };
    probe.remove();
    const vw = window.visualViewport?.width ?? innerWidth;
    const vh = window.visualViewport?.height ?? innerHeight;
    const r = (n: number) => Math.round(n);
    const problems: string[] = [];
    if (!inset.top && !inset.right && !inset.bottom && !inset.left) problems.push('no safe-area insets are set, so nothing was measured');
    const controls = [...root.querySelectorAll<HTMLElement>('a, button, summary')].filter((el) => {
      const b = el.getBoundingClientRect();
      // closed menus' items have no box; a control scrolled inside a menu is that menu's business (menusFitMeasure)
      return b.width > 0 && b.height > 0 && !el.closest('.topbar-menu');
    });
    if (!controls.length) problems.push(`no controls in ${selector}`);
    for (const el of controls) {
      const b = el.getBoundingClientRect();
      const label = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
      const under: string[] = [];
      if (b.top < inset.top - 1) under.push(`top ${r(inset.top)}`);
      if (b.left < inset.left - 1) under.push(`left ${r(inset.left)}`);
      if (b.right > vw - inset.right + 1) under.push(`right ${r(inset.right)}`);
      if (b.bottom > vh - inset.bottom + 1) under.push(`bottom ${r(inset.bottom)}`);
      if (under.length) problems.push(`"${label}" at ${r(b.left)},${r(b.top)}-${r(b.right)},${r(b.bottom)} is under the ${under.join(', ')} px inset`);
    }
    return problems;
  }, selector);
}
