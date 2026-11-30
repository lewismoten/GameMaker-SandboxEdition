// Layout evidence for the page accessibility audit, evaluated in the browser.
import type { Page } from 'playwright-core';

export function measurePageLayout(page: Page, width: number) {
  return page.evaluate((viewportWidth) => {
    const controls = [
      ...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]'),
    ].filter(
      (el) =>
        el.checkVisibility({ checkVisibilityCSS: true }) &&
        !el.closest('[inert]') &&
        !el.matches(':disabled') &&
        !el.closest('details:not([open]) > :not(summary)'),
    );
    const small = controls.flatMap((el) => {
      const r = el.getBoundingClientRect();
      if (r.width >= 24 && r.height >= 24) return [];
      const inline = (() => {
        if (el.tagName !== 'A' || getComputedStyle(el).display !== 'inline') return false;
        // Look for visible words outside links in the same text flow. Text in another
        // block, hidden labels and punctuation between navigation links are not prose.
        let container = el.parentElement;
        while (container && ['inline', 'contents'].includes(getComputedStyle(container).display)) container = container.parentElement;
        if (!container) return false;
        const hasWords = (node: Node): boolean => {
          if (node.nodeType === Node.TEXT_NODE) return /[\p{L}\p{N}]/u.test(node.textContent ?? '');
          if (!(node instanceof HTMLElement) || node.matches('a, button, input, select, textarea, [role=button], [role=tab]')) return false;
          if (!['inline', 'contents'].includes(getComputedStyle(node).display) || !node.checkVisibility({ checkVisibilityCSS: true })) return false;
          return [...node.childNodes].some(hasWords);
        };
        return [...container.childNodes].some(hasWords);
      })();
      // Some small drawn hardware buttons have a larger invisible ::before hit area.
      // Count that only when a real 24px square hits this control at all nine sample points.
      const pseudo = getComputedStyle(el, '::before');
      const sx = r.width / el.offsetWidth;
      const sy = r.height / el.offsetHeight;
      const hasHitArea = pseudo.content !== 'none' && pseudo.position === 'absolute' && pseudo.pointerEvents !== 'none';
      const hitWidth = hasHitArea ? parseFloat(pseudo.width) * sx : r.width;
      const hitHeight = hasHitArea ? parseFloat(pseudo.height) * sy : r.height;
      const x = hasHitArea ? r.left + (el.clientLeft + parseFloat(pseudo.left)) * sx + hitWidth / 2 : r.x + r.width / 2;
      const y = hasHitArea ? r.top + (el.clientTop + parseFloat(pseudo.top)) * sy + hitHeight / 2 : r.y + r.height / 2;
      const hit24 =
        hitWidth >= 24 &&
        hitHeight >= 24 &&
        [-11.9, 0, 11.9].every((dx) =>
          [-11.9, 0, 11.9].every((dy) => {
            const hit = document.elementFromPoint(x + dx, y + dy);
            return hit !== null && (hit === el || el.contains(hit));
          }),
        );
      return [{ html: el.outerHTML.slice(0, 600), width: r.width, height: r.height, inline, hit24, hitWidth, hitHeight }];
    });
    const overflow = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return el.checkVisibility({ checkVisibilityCSS: true }) && r.width > 0 && (r.right > viewportWidth + 1 || r.left < -1);
      })
      .slice(0, 40)
      .map((el) => ({ html: el.outerHTML.slice(0, 400), left: el.getBoundingClientRect().left, right: el.getBoundingClientRect().right }));
    return { overflowX: document.documentElement.scrollWidth - viewportWidth, small, overflow };
  }, width);
}
