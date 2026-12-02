// The switch's sizing rules must outrank a page's own "a" rule (the web header's `.topbar a`
// once held it to 24px): every size rule is written as `nav.view-switch a`.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('viewSwitch.css', () => {
  it('sizes its links with a selector that outranks a page header’s "a" rule', () => {
    const css = readFileSync(new URL('./viewSwitch.css', import.meta.url), 'utf8');
    const sized = css.match(/^\s*\.?[\w.]*\s*[^{}\n]*\ba \{[^}]*min-(width|height)/gm) ?? [];
    expect(sized.length).toBeGreaterThan(0);
    for (const rule of sized) expect(rule).toMatch(/nav\.view-switch a \{/);
  });
});
