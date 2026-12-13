// Collection tabs keep keyboard focus while the home page's lists arrive.
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { editorBrowser } from '../../../test/editorBrowser';

const profiles = [1440, 390].flatMap((width) => ['light', 'dark'].flatMap((theme) => ['mine', 'starter', 'community'].map((tab) => ({ width, theme, tab }))));
const axeSource = readFileSync('../node_modules/axe-core/axe.min.js', 'utf8');

// Every case starts a fresh Vite server and Chromium browser (3 to 5 s on a quiet machine); My games also runs axe.
vi.setConfig({ testTimeout: 30_000 });

for (const profile of profiles) {
  const { width, theme, tab } = profile;
  it(`keeps ${tab} focused through loading redraws at ${width} in ${theme}`, () => checkCollectionFocus(profile));
}

it('reactivates the original collection with Space after focusing it without selecting it', () =>
  checkCollectionFocus({ width: 1440, theme: 'light', tab: 'starter' }, true));

async function checkCollectionFocus({ width, theme, tab }: (typeof profiles)[number], refocusOriginal = false) {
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
    if (refocusOriginal) {
      await page.locator('#lib-tab-community').click();
      // Focus alone must leave the other collection selected until Space clicks.
      await original.focus();
      expect(await original.evaluate((el) => el === document.activeElement)).toBe(true);
      expect(await original.getAttribute('aria-selected')).toBe('false');
    }
    const selectedWhileHeld = refocusOriginal ? 'community' : tab;
    expect(await page.getByRole('tab', { selected: true }).getAttribute('id')).toBe(`lib-tab-${selectedWhileHeld}`);
    await page.keyboard.down('Space');
    releaseCatalog();
    await page.evaluate('window.homeReady');
    expect(await page.locator('#lib-tab-cd .lib-cat-count').textContent()).toBe('1 game');
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await original.evaluate((el) => el.isConnected && el === document.activeElement)).toBe(true);
    expect(await activations.evaluate((clicks) => clicks.count)).toBe(0);
    expect(await page.getByRole('tab', { selected: true }).getAttribute('id')).toBe(`lib-tab-${selectedWhileHeld}`);
    expect(await page.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(`lib-tab-${selectedWhileHeld}`);
    await page.keyboard.up('Space');
    expect(await activations.evaluate((clicks) => clicks.count)).toBe(1);
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(await page.getByRole('tab', { selected: true }).getAttribute('id')).toBe(`lib-tab-${tab}`);
    expect(await page.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(`lib-tab-${tab}`);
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
}

it.each([1440, 390].flatMap((width) => ['light', 'dark'].flatMap((theme) => ['arrows', 'search shortcut'].map((via) => ({ width, theme, via })))))(
  'keeps Imported focused during Space after $via starts a Starters read at $width in $theme',
  async ({ width, theme, via }) => {
    const { page, close } = await editorBrowser(undefined, { viewport: { width, height: 900 }, colorScheme: theme as 'light' | 'dark' });
    let releaseCatalog!: () => void;
    const catalog = new Promise<void>((resolve) => (releaseCatalog = resolve));
    try {
      await page.route('**/games/index.json', (route) =>
        route.fulfill({
          json:
            via === 'search shortcut'
              ? [{ id: 'focus-probe', title: 'Focus probe', kind: 'gameware', original: {}, series: 'starter', gam: 'PROBE.GAM', files: [] }]
              : [],
        }),
      );
      await page.route('**/achievements/catalog.ts', async (route) => {
        await catalog;
        await route.continue();
      });
      await page.evaluate(`(async () => {
        localStorage.setItem('gm-theme', ${JSON.stringify(theme)});
        document.documentElement.dataset.theme = ${JSON.stringify(theme)};
        await import('/src/editor/shell/editor.css');
        document.querySelector('#host').outerHTML = '<div id="app" class="modern"><div id="host" class="content"></div></div>';
        const { renderHome } = await import('/src/editor/shell/home.ts');
        history.replaceState(null, '', '#/?tab=${via === 'arrows' ? 'sandbox' : 'imported'}');
        await renderHome(document.querySelector('#host'), { openProject() {} });
      })()`);
      const tabs = page.getByRole('tablist', { name: 'Game collections' });
      const keyFocus = await tabs.evaluateHandle((el) => {
        const focused: string[] = [];
        // Registered after Home's handler: observe focus before the keydown returns.
        el.addEventListener('keydown', (event) => {
          if ((event as KeyboardEvent).key === 'ArrowLeft') focused.push(document.activeElement?.id ?? '');
        });
        return focused;
      });
      const clicks = await tabs.evaluateHandle((el) => {
        const targets: string[] = [];
        el.addEventListener('click', (event) => targets.push((event.target as HTMLElement).closest('button')!.id));
        return targets;
      });
      if (via === 'arrows') await page.locator('#lib-tab-sandbox').focus();
      else {
        await page.getByRole('searchbox', { name: 'Find a game' }).fill('focus-probe');
        await page.getByRole('button', { name: 'Starters has 1 →', exact: true }).focus();
      }
      const catalogRequested = page.waitForRequest('**/achievements/catalog.ts');
      await page.keyboard.press(via === 'arrows' ? 'ArrowLeft' : 'Enter');
      await catalogRequested;
      expect(await page.getByRole('tab', { selected: true }).getAttribute('id')).toBe('lib-tab-starter');
      const imported = page.locator('#lib-tab-imported');
      if (via === 'arrows') await page.keyboard.press('ArrowLeft');
      else {
        await imported.focus();
        await page.keyboard.press('Enter');
        expect(await clicks.jsonValue()).toEqual(['lib-tab-imported']);
        await clicks.evaluate((targets) => (targets.length = 0));
      }
      expect(await imported.evaluate((el) => el === document.activeElement)).toBe(true);
      expect(await imported.getAttribute('aria-selected')).toBe('true');
      await page.locator('.lib-drop-tile').waitFor({ state: 'visible' });
      const originalPanel = await page.getByRole('tabpanel').evaluateHandle((el) => [...el.children]);

      await page.keyboard.down('Space');
      releaseCatalog();
      await page.evaluate(`(async () => {
        const { loadFinished } = await import('/src/editor/shell/homeDone.ts');
        await loadFinished();
        // Let selection continuations and any completion focus callback run.
        await new Promise(resolve => setTimeout(resolve, 0));
      })()`);
      expect(await imported.evaluate((el) => el === document.activeElement)).toBe(true);
      expect(await imported.getAttribute('aria-selected')).toBe('true');
      expect(await page.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe('lib-tab-imported');
      expect(await originalPanel.evaluate((children) => children.every((el, i) => el === document.querySelector('[role=tabpanel]')!.children[i]))).toBe(true);
      expect(await clicks.jsonValue()).toEqual([]);
      await page.keyboard.up('Space');
      expect(await clicks.jsonValue()).toEqual(['lib-tab-imported']);
      expect(await imported.evaluate((el) => el === document.activeElement)).toBe(true);
      expect(await page.getByRole('tab', { selected: true }).getAttribute('id')).toBe('lib-tab-imported');
      expect(await keyFocus.jsonValue()).toEqual(via === 'arrows' ? ['lib-tab-starter', 'lib-tab-imported'] : []);
    } finally {
      releaseCatalog();
      await close();
    }
  },
);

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
