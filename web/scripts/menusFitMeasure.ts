// What menusFit.ts measures in an open header menu (the ⋯ More menu, the ⚙ gear menu): it ends inside the
// viewport, the page did not grow to hold it, and every item can be reached by scrolling inside the menu.
import type { Page } from 'playwright-core';

/** Problems with the open menu matched by `selector`, measured against the visual viewport; empty when it fits. */
export async function measureMenu(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((selector) => {
    const menu = document.querySelector<HTMLElement>(selector);
    if (!menu || !menu.offsetWidth) return [`no open menu at ${selector}`];
    const vw = window.visualViewport?.width ?? innerWidth;
    const vh = window.visualViewport?.height ?? innerHeight;
    const r = (n: number) => Math.round(n);
    const problems: string[] = [];
    const b = menu.getBoundingClientRect();
    if (b.top < -1 || b.left < -1 || b.bottom > vh + 1 || b.right > vw + 1)
      problems.push(`menu ${r(b.width)}x${r(b.height)} at ${r(b.left)},${r(b.top)} leaves ${r(vw)}x${r(vh)}`);
    // the page's size without the menu, read in the same task so content still loading cannot change it in between
    const de = document.documentElement;
    menu.style.display = 'none';
    const before = { height: de.scrollHeight, width: de.scrollWidth };
    menu.style.display = '';
    if (de.scrollHeight > Math.max(before.height, vh) + 1) problems.push(`page grew from ${before.height} to ${de.scrollHeight} tall`);
    if (de.scrollWidth > Math.max(before.width, vw) + 1) problems.push(`page grew from ${before.width} to ${de.scrollWidth} wide`);
    if (menu.scrollWidth > menu.clientWidth + 1) problems.push(`menu scrolls sideways (${menu.scrollWidth} in ${menu.clientWidth})`);
    const scrolls = menu.scrollHeight > menu.clientHeight + 1;
    if (scrolls && !/(auto|scroll)/.test(getComputedStyle(menu).overflowY))
      problems.push(`menu is cut off (${menu.scrollHeight} in ${menu.clientHeight}) and cannot scroll`);
    const items = [...menu.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el.offsetHeight > 0 && el.tagName !== 'HR');
    const initialTop = menu.scrollTop;
    for (const item of items) {
      const last = item === items.at(-1);
      if (last) menu.scrollTop = menu.scrollHeight;
      else if (scrolls) {
        // Move only the menu. Scrolling an ancestor could hide the very clipping this checks.
        const rect = item.getBoundingClientRect();
        menu.scrollTop += rect.top + rect.height / 2 - (b.top + menu.clientTop + menu.clientHeight / 2);
      }
      const rect = item.getBoundingClientRect();
      const label = (item.textContent ?? '').trim().slice(0, 24);
      if (last && (rect.top < Math.max(b.top, 0) - 1 || rect.bottom > Math.min(b.bottom, vh) + 1))
        problems.push(`last item "${label}" at ${r(rect.top)}-${r(rect.bottom)} is out of view`);
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      if (!item.contains(hit)) problems.push(`item "${label}" is unreachable`);
    }
    menu.scrollTop = initialTop;
    return problems;
  }, selector);
}
