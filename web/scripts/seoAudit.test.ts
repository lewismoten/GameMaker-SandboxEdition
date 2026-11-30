// Exercise the built-folder audit against good metadata and deliberate regressions.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { metaTags, OG_IMAGE, SITE_URL } from '../src/seo/site';

const script = join(__dirname, 'seoAudit.mjs');
const title = 'A public game page';
const description = 'Play a sample DOS game in your browser with a keyboard, game controller or touch controls.';
const page = () =>
  `<!doctype html><html lang="en"><head><title>${title}</title>${metaTags({ title, description, url: SITE_URL, image: OG_IMAGE, imageAlt: 'A game title screen' })}</head><body><h1>Sample game</h1><p>Play this sample game in your browser with a keyboard or touch controls. Explore the levels, collect items, and discover what is waiting at the end of the game.</p></body></html>`;

function fixture(run: (dir: string) => void, entry = 'index.html'): void {
  const dir = mkdtempSync(join(tmpdir(), 'gm-seo-audit-'));
  try {
    writeFileSync(join(dir, entry), page());
    writeFileSync(join(dir, 'og-image.png'), 'image placeholder for path validation only');
    writeFileSync(join(dir, 'sitemap.xml'), `<urlset><url><loc>${SITE_URL}${entry === 'index.html' ? '' : entry}</loc></url></urlset>`);
    writeFileSync(join(dir, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n`);
    writeFileSync(join(dir, 'llms.txt'), '# Public games');
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('built-site SEO audit', () => {
  it('rejects a thin source body even when hidden code and headings are long', () => {
    fixture((dir) => {
      const html = page().replace(
        /<p>.*?<\/p>/,
        `<p>Turn on JavaScript to play.</p><!-- ${'comment '.repeat(30)} --><style>${'style '.repeat(30)}</style><script>${'script '.repeat(30)}</script><h2>${'heading '.repeat(30)}</h2>`,
      );
      writeFileSync(join(dir, 'index.html'), html);
      const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('index.html: source body text too short');
    });
  });

  it('accepts complete metadata and intentionally unindexed utility pages', () => {
    fixture((dir) => {
      writeFileSync(
        join(dir, 'helper.html'),
        '<html lang="en"><head><title>Helper</title><meta name="robots" content="noindex"></head><body><h1>Helper</h1></body></html>',
      );
      writeFileSync(
        join(dir, 'standalone.html'),
        '<html lang="en"><head><meta name="robots" content="noindex" data-gm-template><title><!--GM:TITLE--></title></head><body></body></html>',
      );
      expect(execFileSync(process.execPath, [script, dir], { encoding: 'utf8' })).toContain('problems 0');
    });
  });

  it('checks section IDs in the linked document and accepts app routes', () => {
    fixture((dir) => {
      writeFileSync(join(dir, 'index.html'), page().replace('<h1>', '<h1 id="home">'));
      const links = ['#section', '#home', 'index.html#home', 'index.html#section', './#/help', '#/desk', 'absent.html#/help'];
      writeFileSync(
        join(dir, 'guide.html'),
        `<html lang="en"><head><title>Guide</title><meta name="robots" content="noindex"></head><body>
          <h1 id="section">Guide</h1>${links.map((href) => `<a href="${href}">Next</a>`).join('')}</body></html>`,
      );
      const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
      expect(result.stdout.trim().split('\n').slice(1)).toEqual([
        'guide.html: broken link #home',
        'guide.html: broken link index.html#section',
        'guide.html: broken link absent.html#/help',
      ]);
      expect(result.status).toBe(1);
    });
  });

  it('ignores links in HTML comments while checking live links', () => {
    fixture((dir) => {
      const links = '<a href="#home">Home</a><!--\n<a href="#nonexistent">Old link</a>\n--><a href="#missing">Broken</a>';
      writeFileSync(join(dir, 'index.html'), page().replace('<h1>', `<h1 id="home">`).replace('</body>', `${links}</body>`));
      const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stdout.trim().split('\n').slice(1)).toEqual(['index.html: broken link #missing']);
    });
  });

  it('accepts the portable web player without an address of its own and rejects one that names it', () => {
    fixture((dir) => {
      const head = (url?: string) => {
        const t = 'The downloadable web player';
        const d = 'One web page that plays old Game-Maker games from the folders beside it, on any web host.';
        return `<head><title>${t}</title>${metaTags({ title: t, description: d, url, image: OG_IMAGE, imageAlt: 'A game title screen' })}</head>`;
      };
      const portable = page().replace(/<head>[\s\S]*<\/head>/, head());
      expect(portable).not.toContain('rel="canonical"');
      writeFileSync(join(dir, 'sitemap.xml'), `<urlset><url><loc>${SITE_URL}</loc></url><url><loc>${SITE_URL}web-player.html</loc></url></urlset>`);
      writeFileSync(join(dir, 'web-player.html'), portable);
      expect(execFileSync(process.execPath, [script, dir], { encoding: 'utf8' })).toContain('problems 0');
      const named = page().replace(/<head>[\s\S]*<\/head>/, head(`${SITE_URL}web-player.html`));
      const address = `${SITE_URL}web-player.html`;
      const canonical = named.replace(/<meta property="og:url"[^>]*>/, '');
      const ogUrl = named.replace(/<link rel="canonical"[^>]*>/, '');
      expect(canonical).not.toContain('og:url');
      expect(ogUrl).not.toContain('rel="canonical"');
      // Canonical only, og:url only, then the forms an exact pattern would miss: attributes reversed, single
      // quotes, og:url reversed, twitter:url, and JSON-LD naming the address.
      for (const variant of [
        canonical,
        ogUrl,
        portable.replace('</head>', `<link href="${address}" rel="canonical" /></head>`),
        portable.replace('</head>', `<link rel='canonical' href='${address}' /></head>`),
        portable.replace('</head>', `<meta content="${address}" property='og:url' /></head>`),
        portable.replace('</head>', `<meta name="twitter:url" content="${address}" /></head>`),
        portable.replace(
          '</body>',
          `<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","url":"${address}"}</script></body>`,
        ),
        portable.replace(
          '</body>',
          `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","@id":"${address}"}]}</script></body>`,
        ),
      ]) {
        writeFileSync(join(dir, 'web-player.html'), variant);
        const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
        expect(result.status, variant).toBe(1);
        expect(result.stdout).toContain('web-player.html: portable page names an address');
      }
    });
  });

  const address = SITE_URL + 'web-player.html';
  const canonical = `<link rel=canonical href="${address}">`;
  const portableProblem = 'web-player.html: portable page names an address';
  const jsonLd = (fields: object, attrs = 'type="application/ld+json"') =>
    `<script ${attrs}>${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', ...fields })}</script>`;

  function checkPortable(extra: string, problems: string[], location: 'head' | 'body' = 'head'): void {
    fixture((dir) => {
      const player = page().replace(/<link rel="canonical"[^>]*>|<meta property="og:url"[^>]*>/g, '');
      writeFileSync(join(dir, 'web-player.html'), player.replace(`</${location}>`, `${extra}</${location}>`));
      const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
      expect(result.stdout.trim().split('\n')).toEqual([`pages 1, sitemap urls 1, problems ${problems.length}`, ...problems]);
      expect(result.status).toBe(problems.length ? 1 : 0);
    }, 'web-player.html');
  }

  it('Q513 counts the live canonical between comment delimiters in attributes', () => {
    checkPortable(`<meta name="example" content="<!--"><link rel="canonical" href="${address}"><meta name="example" content="-->">`, [portableProblem]);
  });

  it('Q513 ignores link examples in templates, textareas and attributes', () => {
    checkPortable(`<template>${canonical}</template>`, []);
    checkPortable(`<textarea>${canonical}</textarea>`, [], 'body');
    checkPortable(`<div data-example='${canonical}'></div>`, [], 'body');
    checkPortable('<template><meta property="og:url"></template>', []);
  });

  it('Q513 requires a live canonical in an indexed page head', () => {
    fixture((dir) => {
      writeFileSync(join(dir, 'index.html'), page().replace(/<link rel="canonical"[^>]*>/, '<template>$&</template>'));
      const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stdout.trim().split('\n')).toEqual([
        'pages 1, sitemap urls 1, problems 3',
        'index.html: no canonical',
        'index.html: missing or inconsistent og:url',
        'index.html: expected one canonical',
      ]);
    });
  });

  it('Q514 compares the normalized origin and project directory', () => {
    checkPortable(jsonLd({ url: address.replace('lewismoten', 'LEWISMOTEN') }), [portableProblem]);
    checkPortable(jsonLd({ '@id': address.replace('.io/', '.io:443/') }), [portableProblem]);
    checkPortable(jsonLd({ url: SITE_URL + '../elsewhere/' }), []);
    checkPortable(jsonLd({ url: address.replace('https:', '') }), [portableProblem]);
    checkPortable(jsonLd({ url: 'web-player.html' }), []);
  });

  it('Q515 checks URL arrays and explicit value objects', () => {
    const elsewhere = 'https://example.org/';
    checkPortable(jsonLd({ url: [address] }), [portableProblem]);
    checkPortable(jsonLd({ url: [elsewhere, address, elsewhere] }), [portableProblem]);
    checkPortable(jsonLd({ url: [address, elsewhere, address] }), [portableProblem]);
    checkPortable(jsonLd({ url: { '@value': address, '@type': 'https://schema.org/URL' } }), [portableProblem]);
    checkPortable(jsonLd({ url: [] }), []);
    checkPortable(jsonLd({ url: [elsewhere, elsewhere + 'page'] }), []);
  });

  it('Q516 selects JSON-LD by the actual script type and validates its raw text', () => {
    checkPortable(jsonLd({ url: address }, 'data-label="x > y" type="application/ld+json"'), [portableProblem]);
    checkPortable(jsonLd({ url: address }, 'type="application/json" data-type="application/ld+json"'), []);
    checkPortable(jsonLd({ url: address }).replace('</script>', '</script >'), [portableProblem]);
    checkPortable(`<template>${jsonLd({ url: address })}</template>`, []);
    checkPortable(jsonLd({ name: '<!--', url: address, description: '-->' }), [portableProblem]);
    checkPortable("<script type='application/ld+json'>{</script>", ['web-player.html: invalid JSON-LD']);
  });

  it('Q517 uses the first rel attribute and decodes character references', () => {
    checkPortable(`<link rel="canonical" href="${address}" rel="alternate">`, [portableProblem]);
    checkPortable(`<link rel="alternate" href="${address}" rel="canonical">`, []);
    checkPortable(`<link rel="can&#x6f;nical" href="${address}">`, [portableProblem]);
    checkPortable(`<link rel="alternate&Tab;canonical" href="${address}">`, [portableProblem]);
  });

  it('fails on long descriptions, missing language or Twitter tags, and secret content', () => {
    fixture((dir) => {
      const games = join(__dirname, '../../games');
      const secret = readdirSync(games)
        .flatMap((id) => {
          try {
            return [JSON.parse(readFileSync(join(games, id, 'about.json'), 'utf8')) as { secret?: boolean; title: string }];
          } catch {
            return [];
          }
        })
        .find((g) => g.secret)!;
      expect(secret).toBeDefined();
      const html = page()
        .replace('lang="en"', '')
        .replace(/<meta name="twitter:title"[^>]*>/, '')
        .replace(description, 'x'.repeat(161))
        .replace('</body>', `<p>${secret.title}</p></body>`);
      writeFileSync(join(dir, 'index.html'), html);
      const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      for (const finding of ['description length 161', 'missing English lang', 'inconsistent twitter:title', 'secret game exposed'])
        expect(result.stdout).toContain(finding);
    });
  });
});
