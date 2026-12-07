// Shared magazine links and reloading preserve the issue and page being read.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('opens copied Spring 1993 links and keeps issue changes on reload', async () => {
  const bundle = await build({
    stdin: {
      contents: `import { mountMagazine } from './src/manual/magazine/viewer';
        import { issueFor } from './src/manual/magazine/masthead';
        const p = new URLSearchParams(location.hash.split('?')[1]);
        mountMagazine(document.querySelector('main'), { where: 'web', issue: issueFor(Number(p.get('vol')), Number(p.get('num'))).which, start: p.get('page') || undefined });`,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    write: false,
    loader: { '.css': 'empty', '.md': 'text', '.png': 'empty' },
    define: { 'import.meta': '{}' },
  });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.route('http://localhost/**', (route) =>
      route.request().isNavigationRequest()
        ? route.fulfill({ contentType: 'text/html', body: `<main></main><script>${bundle.outputFiles[0].text}</script>` })
        : route.fulfill({ json: [] }),
    );
    const page = await context.newPage();
    await page.goto('http://localhost/#/magazine?vol=1&num=4');
    const reprinted = page.getByRole('link', { name: 'Reprinted' });
    await reprinted.waitFor();
    const href = await reprinted.getAttribute('href');
    expect(href).toBe('#/magazine?vol=1&num=4&page=ad-reprint');
    const copy = await context.newPage();
    await copy.goto(`http://localhost/${href}`);
    await copy.locator('[data-page="ad-reprint"]').waitFor();
    expect(await copy.locator('.mag-page').first().innerText()).toContain('Spring 1993');

    const switched = await context.newPage();
    await switched.goto('http://localhost/#/magazine?page=back-issue');
    await switched.getByRole('link', { name: 'Read the spring 1993 issue' }).click();
    await switched.getByRole('link', { name: 'Reprinted' }).waitFor();
    expect(new URL(switched.url()).hash).toContain('vol=1&num=4');
    await switched.reload();
    await switched.getByRole('link', { name: 'Reprinted' }).waitFor();
    expect(await switched.locator('.mag-page').first().innerText()).toContain('Spring 1993');
  } finally {
    await browser.close();
  }
}, 30000);
