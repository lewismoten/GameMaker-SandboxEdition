// Audits indexable HTML metadata, source body text, social tags, language, headings, JSON-LD, crawler files,
// secret-game leaks and internal links. Utility pages marked noindex need no search tags.
// Also checks the downloads page against the Starters. Usage: node web/scripts/seoAudit.mjs <dist> [starterIdsFile]
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// parse5 (Ivan Nikulin and contributors, MIT) parses source HTML without executing the page.
import { html, parse } from 'parse5';
const dist = resolve(process.argv[2]);
const BASE = 'https://lewismoten.github.io/GameMaker-SandboxEdition/';
const project = new URL(BASE);
const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? (f === 'assets' ? [] : walk(p)) : [p];
  });
const pages = walk(dist).filter((p) => p.endsWith('.html'));
const rel = (p) => p.slice(dist.length + 1);
// The downloadable web player is put on other hosts, so it names no address of its own
// (hostedPlayerBuild.ts): no canonical and no og:url, though it is indexed here.
const PORTABLE = new Set(['web-player.html']);
const problems = [];
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
const gamesRoot = fileURLToPath(new URL('../../games/', import.meta.url));
const secrets = readdirSync(gamesRoot).flatMap((id) => {
  const about = join(gamesRoot, id, 'about.json');
  if (!existsSync(about)) return [];
  const game = JSON.parse(readFileSync(about, 'utf8'));
  return game.secret === true ? [{ id, title: game.title }] : [];
});
const titles = new Map(),
  descs = new Map();
const noindexPages = new Set();
const stripCommentsAndScripts = (h) => h.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const idsByPage = new Map();
function* attributeValues(markup, tags, name) {
  for (const tag of markup.matchAll(tags)) {
    for (const attribute of tag[1].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      if (attribute[1].toLowerCase() === name) yield attribute[2] ?? attribute[3] ?? attribute[4] ?? '';
    }
  }
}
// parse5 keeps template contents in a separate fragment, outside the document's child nodes.
function readMetadata(source) {
  const headMeta = [];
  const canonicals = [];
  const scripts = [];
  let title;
  let hasTemplateMarker = false;
  let namesAddress = false;
  let noindex = false;
  const nodes = [parse(source)];
  for (const node of nodes) {
    for (const child of node.childNodes ?? []) if (child.tagName) nodes.push(child);
    if (node.namespaceURI !== html.NS.HTML) continue;
    const inHead = node.parentNode?.tagName === 'head';
    const attr = (name) => node.attrs.find((a) => a.name === name)?.value;
    const text = () => node.childNodes.map((child) => child.value ?? '').join('');
    if (node.tagName === 'title' && inHead) title ??= text();
    if (node.tagName === 'link') {
      const relations = attr('rel')
        ?.toLowerCase()
        .split(/[\t\n\f\r ]+/);
      if (relations?.includes('canonical')) {
        namesAddress = true;
        if (inHead) canonicals.push(attr('href'));
      }
    }
    if (node.tagName === 'meta') {
      const name = attr('name')?.toLowerCase();
      const property = attr('property')?.toLowerCase();
      if ([name, property].some((key) => key === 'og:url' || key === 'twitter:url')) namesAddress = true;
      if (inHead) {
        const content = attr('content');
        headMeta.push({ name, property, content });
        if (name === 'robots' && /\bnoindex\b/i.test(content)) noindex = true;
        if (attr('data-gm-template') !== undefined) hasTemplateMarker = true;
      }
    }
    if (node.tagName === 'script' && attr('type')?.trim().toLowerCase() === 'application/ld+json') scripts.push(text());
  }
  const meta = (key, field) => headMeta.find((tag) => (field ? tag[field] === key : tag.name === key || tag.property === key))?.content;
  return { meta, title, hasTemplateMarker, canonicals, namesAddress, scripts, noindex };
}

function claimsProjectUrl(value, isUrl = false) {
  if (Array.isArray(value)) return value.some((item) => claimsProjectUrl(item, isUrl));
  if (value && typeof value === 'object') {
    return Object.entries(value).some(([key, item]) => claimsProjectUrl(item, key === 'url' || key === '@id' || (isUrl && key === '@value')));
  }
  if (!isUrl || typeof value !== 'string') return false;
  // The player can be served anywhere. A relative path names no host, but a //host/path does.
  const url = URL.parse(value, 'https://localhost/');
  return url?.origin === project.origin && url.pathname.startsWith(project.pathname);
}
function hasSection(target, fragment) {
  if (!idsByPage.has(target)) {
    const markup = stripCommentsAndScripts(readFileSync(target, 'utf8'));
    const ids = attributeValues(markup, /<[a-z][\w:-]*\s+((?:[^>"']|"[^"]*"|'[^']*')*)>/gi, 'id');
    idsByPage.set(target, new Set(Array.from(ids, decode)));
  }
  try {
    fragment = decodeURIComponent(fragment);
  } catch {
    // A literal percent sign can be part of an ID.
  }
  return idsByPage.get(target).has(fragment);
}
for (const p of pages) {
  const h = readFileSync(p, 'utf8');
  const n = rel(p);
  const { meta, title, hasTemplateMarker, canonicals, namesAddress, scripts, noindex } = readMetadata(h);
  if (noindex) noindexPages.add(p);
  if (n.startsWith('google')) continue;
  const markup = h.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  const desc = meta('description', 'name');
  const [canon] = canonicals;
  const ogt = meta('og:title', 'property');
  const ogi = meta('og:image', 'property');
  if (!/<html\b[^>]*\blang="en(?:-[^"]+)?"/.test(h)) problems.push(`${n}: missing English lang`);
  if (secrets.some((g) => decode(h).toLowerCase().includes(g.title.toLowerCase()) || h.includes(`play-${g.id}.html`) || h.includes(`originals/${g.id}/`)))
    problems.push(`${n}: secret game exposed`);
  if (!title && !hasTemplateMarker) problems.push(`${n}: no title`);
  if (title) titles.set(title, [...(titles.get(title) || []), n]);
  if (!noindex && !desc) problems.push(`${n}: no meta description`);
  else if (desc) {
    descs.set(desc, [...(descs.get(desc) || []), n]);
    if (desc.length < 50 || desc.length > 160) problems.push(`${n}: description length ${desc.length}`);
  }
  const portable = PORTABLE.has(n);
  let claimsAddress = namesAddress;
  for (const source of scripts) {
    let data;
    try {
      data = JSON.parse(source);
    } catch {
      problems.push(`${n}: invalid JSON-LD`);
      continue;
    }
    if (data?.['@context'] !== 'https://schema.org') problems.push(`${n}: unexpected JSON-LD context`);
    if (portable && claimsProjectUrl(data)) claimsAddress = true;
  }
  if (portable && claimsAddress) problems.push(`${n}: portable page names an address`);
  if (!noindex && !portable) {
    if (!canon) problems.push(`${n}: no canonical`);
    else if (!canon.startsWith(BASE)) problems.push(`${n}: canonical ${canon}`);
    else if (canon !== BASE + (n === 'index.html' ? '' : n)) problems.push(`${n}: canonical differs ${canon}`);
  }
  if (!noindex && !ogt) problems.push(`${n}: no og:title`);
  if (!noindex && !ogi) problems.push(`${n}: no og:image`);
  else if (ogi && ogi.startsWith(BASE) && !existsSync(join(dist, ogi.slice(BASE.length)))) problems.push(`${n}: og:image missing ${ogi}`);
  if (!noindex) {
    for (const [key, expected] of [
      ['og:title', title],
      ['twitter:title', title],
      ['og:description', desc],
      ['twitter:description', desc],
      ...(portable ? [] : [['og:url', canon]]),
      ['twitter:image', ogi],
    ]) {
      const value = meta(key);
      if (!value || value !== expected) problems.push(`${n}: missing or inconsistent ${key}`);
    }
    for (const key of ['og:type', 'og:image:alt', 'twitter:card', 'twitter:image:alt']) if (!meta(key)) problems.push(`${n}: missing ${key}`);
    if (!portable && canonicals.length !== 1) problems.push(`${n}: expected one canonical`);
    if ((markup.match(/<h1[ >]/g) || []).length !== 1) problems.push(`${n}: expected one h1`);
    // Count readable source body text, not headings, metadata, code, styles or comments.
    const body = (h.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [])[1] || '';
    const bodyText = decode(
      stripCommentsAndScripts(body)
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi, '')
        .replace(/<[^>]*>/g, ' '),
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (bodyText.length < 150) problems.push(`${n}: source body text too short (${bodyText.length} characters; minimum 150)`);
  }
  if (!noindex && !/<h1[ >]/.test(markup)) problems.push(`${n}: no h1`);
  // internal links
  for (const link of attributeValues(stripCommentsAndScripts(h), /<a\s+((?:[^>"']|"[^"]*"|'[^']*')*)>/gi, 'href')) {
    let href = decode(link);
    if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(href) && !href.startsWith(BASE)) continue;
    const absolute = href.startsWith(BASE);
    href = absolute ? href.slice(BASE.length) : href;
    const file = href.split(/[?#]/)[0];
    let target = file ? join(absolute || file.startsWith('/') ? dist : dirname(p), file) : absolute ? join(dist, 'index.html') : p;
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
    const fragment = href.includes('#') ? href.slice(href.indexOf('#') + 1) : '';
    if (!existsSync(target) || (target.endsWith('.html') && fragment && !fragment.startsWith('/') && !hasSection(target, fragment)))
      problems.push(`${n}: broken link ${link}`);
  }
  for (const m of markup.matchAll(/<img\s[^>]*>/g)) if (!/\balt=/.test(m[0])) problems.push(`${n}: img without alt`);
}
for (const [t, l] of titles) if (l.length > 1) problems.push(`duplicate title "${t}": ${l.slice(0, 4).join(', ')}${l.length > 4 ? ` (+${l.length - 4})` : ''}`);
for (const [, l] of descs) if (l.length > 1) problems.push(`duplicate description (${l.length}): ${l.slice(0, 3).join(', ')}`);
// sitemap and robots
const robots = readFileSync(join(dist, 'robots.txt'), 'utf8');
if (!robots.includes(`Sitemap: ${BASE}sitemap.xml`)) problems.push('robots.txt: missing sitemap');
const sm = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
for (const l of locs) {
  if (!l.startsWith(BASE)) {
    problems.push(`sitemap: foreign ${l}`);
    continue;
  }
  const f = l.slice(BASE.length).split(/[?#]/)[0] || 'index.html';
  if (!existsSync(join(dist, f))) problems.push(`sitemap: missing file ${l}`);
  else if (noindexPages.has(join(dist, f))) problems.push(`sitemap: noindex page ${l}`);
}
if (new Set(locs).size !== locs.length) problems.push('sitemap: duplicate URLs');
const discoverability = sm + robots + readFileSync(join(dist, 'llms.txt'), 'utf8');
if (secrets.some((g) => discoverability.toLowerCase().includes(g.title.toLowerCase()) || discoverability.includes(`play-${g.id}.html`)))
  problems.push('crawler files: secret game exposed');
const inMap = new Set(locs.map((l) => l.slice(BASE.length).split(/[?#]/)[0] || 'index.html'));
for (const p of pages) {
  const n = rel(p);
  if (!inMap.has(n) && !n.startsWith('google') && !noindexPages.has(p)) problems.push(`not in sitemap: ${n}`);
}
if (process.argv[3]) {
  const ids = readFileSync(process.argv[3], 'utf8').split(/\s+/).filter(Boolean);
  const dl = existsSync(join(dist, 'downloads.html')) ? readFileSync(join(dist, 'downloads.html'), 'utf8') : '';
  let play = 0;
  for (const id of ids) {
    if (existsSync(join(dist, `play-${id}.html`))) play++;
    if (new RegExp(`downloads/[^"]*${id}[^"/]*\\.zip|[?&/]${id}[."&]`).test(dl)) problems.push(`downloads.html mentions Starter ${id}`);
  }
  console.log(`starters: ${ids.length}, with play page: ${play}, in sitemap: ${ids.filter((i) => inMap.has(`play-${i}.html`)).length}`);
}
console.log(`pages ${pages.length}, sitemap urls ${locs.length}, problems ${problems.length}`);
console.log(problems.join('\n'));

process.exitCode = problems.length ? 1 : 0;
