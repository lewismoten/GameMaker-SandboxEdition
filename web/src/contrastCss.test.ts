// Keeps three text colors that failed axe's contrast check readable: each rule's color is read from its
// stylesheet and measured (WCAG 2 ratio, 4.5:1) against the background it sits on.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** The `color: #rrggbb` of the first rule whose selector line is exactly `selector {` and that sets one. */
function ruleColor(file: string, selector: string): string {
  const css = readFileSync(new URL(file, import.meta.url), 'utf8');
  const head = `\n${selector} {`;
  for (let at = css.indexOf(head); at >= 0; at = css.indexOf(head, at + 1)) {
    const m = /color:\s*(#[0-9a-f]{6})/i.exec(css.slice(at, css.indexOf('}', at)));
    if (m) return m[1];
  }
  throw new Error(`no color in ${selector} (${file})`);
}

describe('text colors that once failed contrast', () => {
  it('Integrator help text sits on the board navy in both themes', () => {
    expect(ratio(ruleColor('./editor/editors/integrator/integrator.css', '.grator-tips'), '#05061a')).toBeGreaterThanOrEqual(4.5);
  });
  it('the blank disk label reads on the dimmed paper', () => {
    expect(ratio(ruleColor('./desk/disks/diskBox.css', ".floppy[data-kind='blank'] .label"), '#cdcac1')).toBeGreaterThanOrEqual(4.5);
  });
  it('the demo play clock reads on the light panel', () => {
    expect(ratio(ruleColor('./editor/editors/recording/recording.css', '.rec-tl-clock'), '#e9ecf2')).toBeGreaterThanOrEqual(4.5);
  });
});
