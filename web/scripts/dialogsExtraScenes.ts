// Extra dialog fixtures exercise the real exported views without changing user data.
import type { Page } from 'playwright-core';
import type { Scene } from './dialogsFitScenes';

/** Import the real dialog module in the page; do not await its close promise. */
const moduleScene = (id: string, module: string, fn: string, args: unknown[] = []): Scene => ({
  id,
  open: async (page: Page) => {
    await page.waitForSelector('.topbar', { timeout: 15000 });
    const needsProject = /\$(project|palette|blocks|game|scene|scenes|version|paletteFile)/.test(JSON.stringify(args));
    if (needsProject) {
      await page.getByText('+ New game').first().click();
      await page.getByText('Ready to play').click();
      // New game saves the project before navigating to the editor that shows Optimize.
      await page.waitForSelector('text=Optimize', { timeout: 30000 });
    }
    // A string expression keeps vite-node from rewriting browser imports as SSR helpers.
    const openDialog = `(async () => {
      const { module, fn, args, needsProject } = ${JSON.stringify({ module, fn, args, needsProject })};
      const styles = module.startsWith('editor/editors/blocks/') ? ['editor/editors/blocks/blocks.css', 'editor/editors/blocks/groupView.css']
        : module.startsWith('editor/editors/palette/') ? ['editor/editors/palette/palette.css']
        : module === 'editor/disk/compareDialog' ? ['editor/disk/diskTool.css'] : [];
      // The browser caches failed imports, so use a fresh URL for a same-page retry.
      const load = async (url) => {
        try { return await import(url); } catch (error) {
          await new Promise((done) => setTimeout(done, 1500));
          return await import(url + '?retry=' + Date.now());
        }
      };
      await Promise.all(styles.map((style) => load('/src/' + style)));
      const api = await load('/src/' + module + '.ts');
      let project, palette, blocks;
      if (needsProject) {
        const { loadProject } = await load('/src/project/storage.ts');
        const { Project } = await load('/src/editor/core/project.ts');
        const id = location.hash.split('/')[2];
        const stored = await loadProject(id);
        if (!stored) throw new Error('Ready-to-play fixture did not persist');
        project = new Project(id, stored.record.name, stored.record.gam, stored.files, stored.record.companion);
        palette = project.paletteFor('mygame.map').palette;
        const { parseBlocks, BLOCK_COUNTS } = await load('/packages/engine/src/formats/blocks.ts');
        blocks = parseBlocks(project.files.get(project.files.byExtension('bbl')[0]), BLOCK_COUNTS.bbl);
      }
      const revive = (value) => {
        if (value === '$noop') return () => undefined;
        if (value === '$project') return project;
        if (value === '$palette') return palette;
        if (value === '$paletteFile') return project.files.byExtension('pal')[0];
        if (value === '$blocks') return blocks;
        if (value === '$game') return project.game();
        if (value === '$scene') return project.game().scenes[1];
        if (value === '$scenes') return project.game().scenes;
        if (value === '$version') return new Map(project.files.entries());
        if (Array.isArray(value)) return value.map(revive);
        if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, revive(item)]));
        return value;
      };
      void api[fn](...args.map(revive));
    })()`;
    try {
      await page.evaluate(openDialog);
    } catch (error) {
      if (!(error instanceof Error && error.message.includes('Execution context was destroyed'))) throw error;
      await page.waitForLoadState('domcontentloaded');
      await page.waitForSelector(needsProject ? 'text=Optimize' : '.topbar', { timeout: 15000 });
      await page.evaluate(openDialog);
    }
  },
});

/** `scene` opened with `key` in localStorage set to `value` first (the fixture is this page's own storage). */
const withLocal = (id: string, key: string, value: unknown, scene: Scene): Scene => ({
  ...scene,
  id,
  open: async (page: Page) => {
    await page.waitForSelector('.topbar', { timeout: 15000 });
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(value)] as const);
    await scene.open(page);
  },
});

/** Import history at its 20-record limit, some with failures: the list scrolls, the title and Close stay. */
const fullImportHistory = Array.from({ length: 20 }, (_, i) => ({
  at: Date.UTC(2026, 10, 20 - i, 12),
  source: `games/audit-fixture-${i + 1}.zip`,
  added: 3 + (i % 5),
  skipped: i % 3,
  failed: i % 4 === 1 ? [`BROKEN${i}.GAM: the file ends early`, `ODD${i}.MAP: not a Game-Maker map`] : [],
}));

/** The Library's per-game Disk labels print shop, opened as its shelf does (a real catalog entry). */
const diskLabels: Scene = {
  id: 'disk-labels',
  open: async (page: Page) => {
    await page.waitForSelector('.topbar', { timeout: 15000 });
    await page.evaluate(`(async () => {
      const { loadCatalogList } = await import('/src/project/files.ts');
      const { openPrintShop } = await import('/src/manual/printables/printShop.ts');
      const list = await loadCatalogList();
      const entry = list.find((e) => e.kind === 'shareware' && !e.secret) ?? list[0];
      if (!entry) throw new Error('Disk labels fixture unavailable: the catalog is empty');
      void openPrintShop('disklabels', entry);
    })()`);
    const selected = await page.waitForSelector('.gmb[role="dialog"] .gmb-tray-list li[data-id] button[aria-current="true"]', {
      state: 'attached',
      timeout: 4000,
    });
    if ((await selected.evaluate((button) => button.closest('li')?.dataset.id)) !== 'disklabels') throw new Error('Disk labels is not selected');
  },
  settle: 1500,
  themeFirst: true,
};

/** The map editor's Play and record on the ready-to-play fixture's level (scene 2 plays mygame.map), measured once its player shows ▶ Play. */
const playAndRecordModule = moduleScene('play-and-record', 'editor/widgets/playScene', 'playScene', ['$project', 2, 'mygame.map']);
const playAndRecord: Scene = {
  id: 'play-and-record',
  open: async (page: Page) => {
    await playAndRecordModule.open(page);
    await page.locator('dialog.ps[open] .gm-start').waitFor({ timeout: 15000 });
  },
};

export const extraScenes: Scene[] = [
  diskLabels,
  moduleScene('unsaved-import', 'editor/shell/importWorkspaceFiles', 'confirmUnsavedImport'),
  moduleScene('describe-game', 'assistant/chat/homeDescribe', 'askDescription'),
  moduleScene('quick-color-check', 'editor/colorHelp/quickCheck', 'openQuickCheck'),
  moduleScene('import-history', 'editor/shell/importHistoryDialog', 'showImportHistory'),
  withLocal('import-history-full', 'gm-import-history', fullImportHistory, moduleScene('', 'editor/shell/importHistoryDialog', 'showImportHistory')),
  moduleScene('recently-deleted-empty', 'editor/shell/recentlyDeletedDialog', 'showRecentlyDeleted', ['$noop']),
  moduleScene('damaged-copies-empty', 'editor/shell/damagedCopiesDialog', 'showDamagedCopies', ['$noop']),
  moduleScene('community-submit', 'community/submit', 'submitCommunityGame'),
  moduleScene('sand-key', 'library/sandNote', 'showSandKey'),
  moduleScene('imported-note', 'imported/noteDialog', 'editGameNote', [{ id: 'dialog-audit-fixture', name: 'Audit fixture' }]),
  moduleScene('link-waiting', 'linkIn/dialogs', 'waitingDialog', ['Waiting for the game…', '$noop']),
  moduleScene('link-confirm', 'linkIn/dialogs', 'askToOpen', [
    { from: 'a local file', via: 'link', name: 'Audit fixture', files: 15, bytes: 123456, mode: 'edit', target: 'web', keptAs: 'Audit fixture (my copy)' },
  ]),
  moduleScene('link-error', 'linkIn/dialogs', 'showLinkError', ['The game could not be fetched.', { cors: true }]),
  moduleScene('prompt-text', 'editor/core/ui', 'promptText', ['Rename a file', 'New file name', 'mygame.map']),
  moduleScene('confirm-action', 'editor/core/ui', 'confirmDialog', ['Remove a file?', 'This removes the selected file from this copy.', 'Remove']),
  // an import over a big game: 20 in-use files, some shared, as Snowbound gives (the list scrolls, the buttons stay)
  moduleScene('confirm-list', 'editor/core/ui', 'confirmList', [
    'Replace files in use?',
    'Importing replaces files that are in use.',
    Array.from({ length: 20 }, (_, i) =>
      i % 4 === 3
        ? `STREET${i}.SND is used by: Gale Street · sound set; Jamie Street · sound set; Bowden Drive · sound set; LaVale Mall · sound set. It is shared: it changes in all 4 places.`
        : `STREET${i}.MAP is used by: Gale Street · map; The Pines · map. It is shared: it changes in all 2 places.`,
    ),
    'Replace',
  ]),
  moduleScene('new-block-group', 'editor/editors/blocks/groupDialogs', 'newGroupDialog', [
    { title: 'New group', name: 'Audit group', cols: 2, rows: 2, blocksFor: '$noop' },
  ]),
  moduleScene('choose-rgb-color', 'editor/editors/palette/colorPicker', 'pickColor', [[128, 128, 128]]),
  moduleScene('replace-colors', 'editor/editors/blocks/recolorDialog', 'recolorDialog', ['$palette', 1, 2, true]),
  moduleScene('copy-palette-range', 'editor/editors/palette/paletteCopy', 'paletteCopy', ['$project', '$paletteFile', '$palette', 1, 8]),
  moduleScene('copy-reserved-colors-empty', 'editor/editors/palette/paletteRoleCopy', 'paletteRoleCopy', ['$project', '$palette']),
  moduleScene('choose-background-block', 'editor/widgets/blockChooser', 'chooseBlock', ['Choose a background block', '$blocks', '$palette', 1]),
  moduleScene('make-edge-set', 'editor/editors/blocks/edgeSetDialog', 'edgeSetDialog', ['$blocks', 1, '$palette']),
  moduleScene('suggested-groups-empty', 'editor/editors/blocks/groupDialogs', 'suggestDialog', [
    { suggestions: [], blocks: '$blocks', pal: '$palette', transparent: false, from: 'the ready-to-play fixture' },
  ]),
  moduleScene('instruction-card', 'editor/tools/cards/cardDialog', 'instructionCardDialog', ['$project', '$scene']),
  moduleScene('level-card', 'editor/tools/cards/cardDialog', 'levelCardDialog', ['$project', '$game', 1]),
  moduleScene('opening-sting', 'editor/tools/opening/openingDialog', 'openingDialog', ['$project', '$scene', '$scenes']),
  moduleScene('sound-effect-maker', 'editor/tools/sfxMaker', 'sfxMaker', ['$project']),
  moduleScene('sound-effect-maker-speaker', 'editor/tools/sfxMaker', 'sfxMaker', ['$project', { speaker: true }]),
  moduleScene('file-picker', 'editor/widgets/filePicker', 'pickFile', ['$project', 'bbl']),
  moduleScene('compare-checkpoint', 'editor/disk/compareDialog', 'compareDialog', ['$project', '$version']),
  moduleScene('bot-demo', 'editor/editors/recording/botDemoDialog', 'botDemoDialog', ['$project']),
  playAndRecord,
];
