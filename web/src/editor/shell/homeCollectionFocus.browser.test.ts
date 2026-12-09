// Collection tabs keep keyboard focus while the home page's lists arrive.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

const profiles = [1440, 390].flatMap((width) => ['light', 'dark'].flatMap((theme) => ['mine', 'starter', 'community'].map((tab) => ({ width, theme, tab }))));
const axeSource = readFileSync('../node_modules/axe-core/axe.min.js', 'utf8');

it.each(profiles)('keeps $tab focused through loading redraws at $width in $theme', async ({ width, theme, tab }) => {
  const { page, close } = await editorBrowser(undefined, { viewport: { width, height: 900 }, colorScheme: theme as 'light' | 'dark' });
  let releaseProjects!: () => void;
  let releaseCatalog!: () => void;
  const projects = new Promise<void>((resolve) => (releaseProjects = resolve));
  const catalog = new Promise<void>((resolve) => (releaseCatalog = resolve));
  try {
    // This awaited module holds the first redraw after the project list is read.
    await page.route('**/editor/widgets/devLocalWalk.ts', async (route) => {
      await projects;
      await route.continue();
    });
    // The source-bound fixture uses Vite's DEV path: index.json instead of catalog.json.
    await page.route('**/games/index.json', async (route) => {
      await catalog;
      await route.fulfill({ json: [{ id: 'fixture', title: 'Catalog fixture', kind: 'gameware', path: 'games/fixture/', gam: null, files: [] }] });
    });
    await page.evaluate(`(async () => {
      localStorage.setItem('gm-theme', ${JSON.stringify(theme)});
      document.documentElement.dataset.theme = ${JSON.stringify(theme)};
      await import('/src/editor/shell/editor.css');
      document.querySelector('#host').outerHTML = '<div id="app" class="modern"><div id="host" class="content"></div></div>';
      const { renderHome } = await import('/src/editor/shell/home.ts');
      window.homeReady = renderHome(document.querySelector('#host'), { openProject() {} });
    })()`);
    const button = page.locator(`#lib-tab-${tab}`);
    // Phones reveal the empty library after the initial showcase placeholder.
    await button.waitFor({ state: 'visible' });
    await button.focus();
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    const original = await button.elementHandle();
    const catalogRequested = page.waitForRequest('**/games/index.json');
    releaseProjects();
    await catalogRequested;
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await original.evaluate((el) => el.isConnected)).toBe(true);

    // Enter also redraws the tabs; hold Space across the final catalog redraw to
    // check that the focused button survives an in-progress keyboard activation.
    const activations = await original.evaluateHandle((el) => {
      const clicks = { count: 0 };
      el.addEventListener('click', () => clicks.count++);
      return clicks;
    });
    await page.keyboard.press('Enter');
    expect(await activations.evaluate((clicks) => clicks.count)).toBe(1);
    await activations.evaluate((clicks) => (clicks.count = 0));
    expect(await button.getAttribute('aria-selected')).toBe('true');
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.down('Space');
    releaseCatalog();
    await page.evaluate('window.homeReady');
    expect(await page.locator('#lib-tab-cd .lib-cat-count').textContent()).toBe('1 game');
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await original.evaluate((el) => el.isConnected && el === document.activeElement)).toBe(true);
    expect(await activations.evaluate((clicks) => clicks.count)).toBe(0);
    await page.keyboard.up('Space');
    expect(await activations.evaluate((clicks) => clicks.count)).toBe(1);
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await page.getByRole('tab', { selected: true }).getAttribute('id')).toBe(`lib-tab-${tab}`);
    expect(await page.locator('[role=tab][tabindex="0"]').count()).toBe(1);
    if (tab === 'mine') {
      await page.addScriptTag({ content: axeSource });
      expect(
        await page.evaluate(async () =>
          (
            await (window as unknown as { axe: { run: (element: Element) => Promise<{ violations: { id: string }[] }> } }).axe.run(
              document.querySelector('.lib-cats')!,
            )
          ).violations.map((violation) => violation.id),
        ),
      ).toEqual([]);
    }
  } finally {
    releaseProjects();
    releaseCatalog();
    await close();
  }
});

it('focuses the selected tab when the focused collection disappears, and leaves search focus alone', async () => {
  const { page, close } = await editorBrowser();
  let populated = true;
  try {
    await page.route('**/games/index.json', (route) =>
      route.fulfill({
        json: populated
          ? Array.from({ length: 4 }, (_, i) => ({ id: `fixture-${i}`, title: `Fixture ${i}`, kind: 'shareware', original: {}, series: 'bizarre', gam: null }))
          : [],
      }),
    );
    await page.evaluate(`(async () => {
      const { renderHome } = await import('/src/editor/shell/home.ts');
      history.replaceState(null, '', '#/?tab=mine');
      await renderHome(document.querySelector('#host'), { openProject() {} });
      const { forgetCatalog } = await import('/src/project/files.ts');
      const { CATALOG_CHANGED } = await import('/src/project/catalogWatch.ts');
      window.refreshCatalog = () => {
        forgetCatalog();
        dispatchEvent(new CustomEvent(CATALOG_CHANGED, { detail: { revealed: 0 } }));
      };
    })()`);
    await page.locator('#lib-tab-bizarre').focus();
    populated = false;
    await page.evaluate('window.refreshCatalog()');
    await page.locator('#lib-tab-bizarre').waitFor({ state: 'detached' });
    expect(await page.getByRole('tab', { selected: true }).evaluate((el) => el === document.activeElement)).toBe(true);

    const search = page.getByRole('searchbox', { name: 'Find a game' });
    await search.focus();
    populated = true;
    await page.evaluate('window.refreshCatalog()');
    await page.locator('#lib-tab-bizarre').waitFor();
    expect(await search.evaluate((el) => el === document.activeElement)).toBe(true);
  } finally {
    await close();
  }
});
