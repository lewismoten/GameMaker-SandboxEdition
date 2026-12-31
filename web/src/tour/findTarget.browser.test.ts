// Finding and keeping a tour step's control: on a phone the editor header (editorHead.css) hides
// the file heading for screen readers only, 1px and clipped, so the "map's name" step points at the
// breadcrumb's file instead; and a small figure in front of a large control (Joe before the
// Library's stacks) doesn't count as covering it, while an overlay a press opened does.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { aroundAll, expect, it } from 'vitest';

let browser: Browser;
let script: string;
const headCss = readFileSync(join(__dirname, '../editor/shell/editorHead.css'), 'utf8');

aroundAll(async (runSuite) => {
  const bundle = await build({
    stdin: {
      contents: `import { coveredByPage, findTarget } from './findTarget';
        export const covered = (css) => coveredByPage(document.querySelector(css), (el) => !!el.closest('.tour-layer'));
        import { editorChapter } from './chapters/editor';
        export function mapName() {
          const step = editorChapter.steps.find((s) => s.id === 'editor-map');
          const el = findTarget(step.target);
          return el ? el.className : null;
        }`,
      resolveDir: 'src/tour',
    },
    define: { 'import.meta.url': 'location.href', 'import.meta.env.DEV': 'false' },
    loader: { '.css': 'empty' },
    bundle: true,
    write: false,
    globalName: 'fixture',
  });
  script = bundle.outputFiles[0].text;
  browser = await chromium.launch();
  try {
    await runSuite();
  } finally {
    await browser.close();
  }
});

async function mapNameAt(width: number): Promise<string | null> {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  try {
    await page.setContent(
      `<style>${headCss}</style><main class="editor"><nav class="crumbs"><ol class="crumb-list"><li aria-current="page"><span class="crumb-here">kitchen.map</span></li></ol></nav>` +
        '<div class="row file-head"><h1 class="file-title">kitchen.map</h1></div></main>',
    );
    await page.addScriptTag({ content: script });
    return await page.evaluate('fixture.mapName()');
  } finally {
    await page.close();
  }
}

it('points at the file heading on a wide screen', async () => {
  expect(await mapNameAt(1440)).toBe('file-title');
});

it('points at the breadcrumb’s file on a phone, where the heading is for screen readers only', async () => {
  expect(await mapNameAt(390)).toBe('crumb-here');
});

async function coveredWith(over: string): Promise<boolean> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await page.setContent(
      '<style>body{margin:0}.abs{position:absolute}</style><button class="abs stacks" style="left:100px;top:100px;width:1000px;height:500px">The stacks</button>' +
        `${over}<div class="abs tour-layer" style="inset:0;pointer-events:none"></div>`,
    );
    await page.addScriptTag({ content: script });
    return await page.evaluate('fixture.covered(".stacks")');
  } finally {
    await page.close();
  }
}

it('keeps a large control showing when a small figure stands in front of its middle', async () => {
  expect(await coveredWith('<button class="abs joe" style="left:560px;top:300px;width:80px;height:120px">Joe</button>')).toBe(false);
});

it('counts a control as covered when an overlay its press opened lies over it', async () => {
  expect(await coveredWith('<div class="abs viewer" style="inset:0;background:#000">Viewer</div>')).toBe(true);
});

it('never counts the tour’s own layers as covering', async () => {
  expect(await coveredWith('<div class="abs tour-layer" style="inset:0;background:#000"></div>')).toBe(false);
});
