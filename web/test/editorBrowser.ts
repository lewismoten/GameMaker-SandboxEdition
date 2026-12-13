// Source-bound DOM fixtures for editor regression tests, without games or the app shell.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer as createPortServer } from 'node:net';
import { resolve, join } from 'node:path';
import { createServer, type InlineConfig } from 'vite';
import { forceTheme } from '../scripts/forceTheme';
import { chromium, type BrowserContextOptions, type Page } from 'playwright-core';

async function reservePort() {
  // Vite treats port 0 as its default, so ask the OS for a port before starting Vite.
  const reservation = createPortServer();
  await new Promise<void>((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const reserved = reservation.address();
  if (!reserved || typeof reserved === 'string') throw new Error('Fixture port unavailable');
  await new Promise<void>((resolve, reject) => reservation.close((error) => (error ? reject(error) : resolve())));
  return reserved.port;
}

async function listenOnAvailablePort(config: InlineConfig) {
  const firstPort = config.server?.port;
  for (let attempt = 1; ; attempt++) {
    const port = firstPort === undefined ? await reservePort() : firstPort + attempt - 1;
    const server = await createServer({ ...config, server: { ...config.server, port } });
    try {
      await server.listen();
      return server;
    } catch (error) {
      await server.close();
      if (attempt >= 3 || !(error instanceof Error) || error.message !== `Port ${port} is already in use`) throw error;
    }
  }
}

/** How long the fixture page may take to load and apply its theme (well inside a 30 s case). */
const READY_MS = 15_000;

/**
 * The bare fixture page. With a site theme it applies the stored choice itself, like index.html
 * before first paint and then the Settings menu's themeItem(), so a reload keeps the palette.
 * Its `data-fixture` root attribute says `ready` (or the startup error) once the page can be used.
 */
function fixtureHtml(themed: boolean) {
  const start = themed
    ? `<script>try { document.documentElement.dataset.theme = /^(dark|light|auto)$/.test(localStorage.getItem('gm-theme')) ? localStorage.getItem('gm-theme') : 'dark'; } catch { document.documentElement.dataset.theme = 'dark'; }</script>
<script type="module">
Promise.all([import('/src/editor/shell/editor.css'), import('/src/theme.ts')])
  .then(([, m]) => { m.themeItem(); document.documentElement.dataset.fixture = 'ready'; })
  .catch((error) => { document.documentElement.dataset.fixture = 'error: ' + error; });
</script>`
    : '';
  return `<!doctype html>${start}<main id="host"></main>`;
}

/** Wait (bounded) for a themed fixture page, after the first load or a reload. */
export async function fixtureReady(page: Page) {
  await page.waitForFunction(() => document.documentElement.dataset.fixture, undefined, { timeout: READY_MS });
  const state = await page.evaluate(() => document.documentElement.dataset.fixture);
  if (state !== 'ready') throw new Error(`Fixture page failed to start: ${state}`);
}

export async function editorBrowser(firstPort?: number, { siteTheme, ...options }: BrowserContextOptions & { siteTheme?: 'light' | 'dark' } = {}) {
  const root = resolve(import.meta.dirname, '..');
  const cacheDir = mkdtempSync(join(tmpdir(), 'editor-fixture-'));
  const alias = ['engine', 'tools', 'archives'].flatMap((name) => {
    const dir = resolve(root, 'packages', name);
    const pkg = JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')) as {
      name: string;
      exports: Record<string, { 'gamemaker-source'?: string } | null>;
    };
    return Object.entries(pkg.exports).flatMap(([key, entry]) =>
      entry?.['gamemaker-source']
        ? [
            {
              find: new RegExp('^' + (key === '.' ? pkg.name : pkg.name + key.slice(1)) + '$'),
              replacement: resolve(dir, entry['gamemaker-source']),
            },
          ]
        : [],
    );
  });
  let server: Awaited<ReturnType<typeof createServer>> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    server = await listenOnAvailablePort({
      configFile: false,
      root,
      cacheDir,
      resolve: { alias },
      optimizeDeps: { noDiscovery: true, entries: [] },
      server: { host: '127.0.0.1', port: firstPort, strictPort: true },
    });
    const address = server.httpServer!.address();
    if (!address || typeof address === 'string') throw new Error('Fixture port unavailable');
    const url = `http://127.0.0.1:${address.port}`;
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    if (siteTheme) await forceTheme(context, siteTheme);
    const page = await context.newPage();
    await page.route(url + '/', (route) => route.fulfill({ contentType: 'text/html', body: fixtureHtml(Boolean(siteTheme)) }));
    // Bounded: a stuck import or load must fail here and reach the cleanup below, not hang the caller.
    await page.goto(url, { timeout: READY_MS });
    if (siteTheme) await fixtureReady(page);
    return {
      page,
      close: async () => {
        await browser!.close();
        await server?.close();
        rmSync(cacheDir, { recursive: true, force: true });
      },
    };
  } catch (error) {
    await browser?.close();
    await server?.close();
    rmSync(cacheDir, { recursive: true, force: true });
    throw error;
  }
}
