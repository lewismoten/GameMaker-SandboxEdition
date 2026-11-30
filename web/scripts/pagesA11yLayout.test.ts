// Inline styling alone must not exempt standalone links from the 24px target audit.
import { expect, it } from 'vitest';
import { launch } from './perfLib';
import { measurePageLayout } from './pagesA11yLayout';

it('exempts only inline links in running text', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent(`
      <style>body { font: 16px/16px monospace } a { color: blue }</style>
      <nav><a href="#standalone">X</a></nav>
      <p>Read the <em><a href="#prose">guide</a></em> for details.</p>
      <p><a href="#alone-in-paragraph">X</a></p>
      <nav><a href="#first">X</a> | <a href="#second">Y</a></nav>
      <div><p>Separate text.</p><a href="#separate">X</a></div>
      <p><span hidden>Hidden text.</span><a href="#hidden">X</a></p>
      <p><a href="#block" style="display:inline-block">X</a> is a block target.</p>
    `);
    const layout = await measurePageLayout(page, 390);
    expect(layout.overflowX).toBe(0);
    expect(layout.small).toHaveLength(8);
    const standalone = layout.small.find((s) => s.html.includes('#standalone'))!;
    expect(standalone.width).toBeLessThan(24);
    expect(standalone.height).toBeLessThan(24);
    expect(standalone.hit24).toBe(false);
    expect(standalone.inline).toBe(false);
    expect(layout.small.filter((s) => s.inline).map((s) => s.html)).toEqual([expect.stringContaining('#prose')]);
    expect(layout.small.filter((s) => !s.inline && !s.hit24)).toHaveLength(7);
  } finally {
    await browser.close();
  }
});
