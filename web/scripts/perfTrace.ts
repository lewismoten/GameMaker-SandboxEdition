// Page-load trace: opens each page of the site in a fresh headless Chromium (nothing saved), and
// reports requests and bytes, scripts fetched, time until quiet, LCP, CLS, long tasks, the main
// thread's time (script / layout / style), the heap, and what the page allocated (blob URLs left
// alive and their bytes, workers, audio contexts, bitmaps). Writes JSON, and with --trace a
// Chrome trace per page that opens in DevTools. Runs its own server; never 5173.
//   npm run perf:trace -- [--dist <scratch vite build>] [--port 5195] [--url http://…] [--throttle 4] [--network 4g|slow-4g] [--only desk,help] [--trace <folder>] [--profile <folder>] [--out <folder>]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CDPSession, Page } from 'playwright-core';
import type { GalleryTraceWindow } from '../src/gfx/sandboxShots';
import { applySlowdown, arg, launch, OBSERVE, perfConditions, target } from './perfLib';
import { TRACE_PAGES, waitForTraceContent } from './perfTracePages';

interface Row {
  page: string;
  requests: number;
  kb: number;
  jsFiles: number;
  jsKb: number;
  imgKb: number;
  readyMs: number;
  lcpMs: number;
  cls: number;
  longTasks: number;
  longestMs: number;
  scriptMs: number;
  layoutMs: number;
  styleMs: number;
  heapMb: number;
  nodes: number;
  listeners: number;
  blobs: number;
  liveBlobKb: number;
  workers: number;
  audio: number;
  bitmaps: number;
  biggest: string;
}

const metric = async (cdp: CDPSession) => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return (n: string) => metrics.find((m) => m.name === n)?.value ?? 0;
};

interface CpuProfile {
  nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number } }[];
  samples?: number[];
  timeDeltas?: number[];
}

/** Prints the 15 functions with the most self time in a V8 CPU profile (ms). */
function topSelf(name: string, profile: CpuProfile) {
  const frames = new Map(profile.nodes.map((n) => [n.id, n.callFrame]));
  const self = new Map<string, number>();
  (profile.samples ?? []).forEach((id, i) => {
    const f = frames.get(id)!;
    const key = `${f.functionName || '(anonymous)'} ${f.url.split('/').pop() ?? ''}:${f.lineNumber}`;
    self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas?.[i] ?? 0) / 1000);
  });
  const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 15);
  console.log(`\n${name}: top self time\n` + top.map(([k, ms]) => `  ${ms.toFixed(1).padStart(7)} ms  ${k}`).join('\n'));
}

async function trace(page: Page, cdp: CDPSession, name: string, url: string, ready?: string, traceDir?: string, profileDir?: string): Promise<Row> {
  const dos = name === 'dos.html';
  const mainFrameId = dos ? (await cdp.send('Page.getFrameTree')).frameTree.frame.id : undefined;
  type Transfer = { url: string; type: string; bytes: number; complete: boolean; status?: number; failed?: string };
  const reqs = new Map<string, Transfer>();
  const redirects: Transfer[] = [];
  const http = (r: { url: string }) => /^https?:\/\//i.test(r.url);
  let stopReadiness!: () => void;
  const transferFailed = new Promise<void>((resolve) => (stopReadiness = resolve));
  cdp.on('Network.requestWillBeSent', (e) => {
    const previous = reqs.get(e.requestId);
    if (previous && e.redirectResponse) {
      previous.status = e.redirectResponse.status;
      previous.bytes = e.redirectResponse.encodedDataLength;
      previous.complete = true;
      redirects.push(previous);
    }
    reqs.set(e.requestId, { url: e.request.url, type: e.type ?? '', bytes: 0, complete: false });
  });
  const moduleErrors: string[] = [];
  page.on('console', (message) => {
    const diagnostic = message.text();
    if (dos && message.type() === 'error' && /module script/i.test(diagnostic) && /mime type/i.test(diagnostic))
      moduleErrors.push(`${message.location().url}: ${diagnostic}`);
  });
  cdp.on('Network.responseReceived', (e) => {
    const r = reqs.get(e.requestId);
    if (!r) return;
    r.status = e.response.status;
    // Chromium labels both entry pages and iframes as Document. Redirects stay in the same frame.
    const type = e.type ?? r.type;
    const entryDocument = type === 'Document' && e.frameId === mainFrameId;
    if (dos && http(r) && (r.status >= 500 || (r.status >= 400 && (entryDocument || type === 'Script')))) {
      r.failed = `HTTP ${r.status}`;
      stopReadiness();
    }
  });
  cdp.on('Network.loadingFinished', (e: { requestId: string; encodedDataLength: number }) => {
    const r = reqs.get(e.requestId);
    if (r) {
      r.bytes = e.encodedDataLength;
      r.complete = true;
    }
  });
  // A transfer the page itself cancels (a stream it gave up on) is over: count what arrived. Other failures stay incomplete.
  cdp.on('Network.dataReceived', (e: { requestId: string; encodedDataLength: number }) => {
    const r = reqs.get(e.requestId);
    if (r && !r.complete) r.bytes += e.encodedDataLength;
  });
  cdp.on('Network.loadingFailed', (e: { requestId: string; canceled?: boolean; errorText?: string }) => {
    const r = reqs.get(e.requestId);
    if (!r) return;
    if (e.canceled) r.complete = true;
    else {
      r.failed ??= e.errorText || 'unknown error';
      if (http(r)) stopReadiness();
    }
  });
  function checkTransfers(readinessError?: string) {
    const all = [...redirects, ...reqs.values()];
    const failed = all.filter((r) => r.failed && http(r));
    const incomplete = all.filter((r) => !r.complete && !r.failed && http(r));
    const problems = [
      readinessError,
      readinessError && moduleErrors.length ? `module errors: ${moduleErrors.join(', ')}` : '',
      failed.length ? `failed HTTP transfers: ${failed.map((r) => `${r.url} (${r.failed})`).join(', ')}` : '',
      incomplete.length ? `incomplete HTTP transfers: ${incomplete.map((r) => r.url).join(', ')}` : '',
    ].filter(Boolean);
    if (problems.length) throw new Error(`${name}: ${problems.join('; ')}`);
    return all;
  }
  const anyFailed = () => [...redirects, ...reqs.values()].some((r) => r.failed && http(r));
  async function waitForDos(work: Promise<unknown>, stage?: string) {
    if (!dos) return work;
    try {
      await Promise.race([work, transferFailed]);
    } catch (error) {
      checkTransfers(`${stage ? stage + ': ' : ''}${error instanceof Error ? error.message : String(error)}`);
    }
    if (anyFailed()) checkTransfers();
  }
  await cdp.send('Network.enable');
  // Count cold transfers, including the game ZIP, rather than HTTP-cache hits.
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await applySlowdown(cdp);
  await cdp.send('Performance.enable');
  if (traceDir)
    await cdp.send('Tracing.start', { categories: 'devtools.timeline,v8.execute,disabled-by-default-devtools.timeline', transferMode: 'ReturnAsStream' });
  if (profileDir) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
  }
  const t0 = Date.now();
  await waitForDos(
    page.goto(url).then((navigation) => {
      if (dos && navigation && navigation.status() >= 400) throw new Error(`${navigation.url()} (HTTP ${navigation.status()})`);
    }),
  );
  await waitForTraceContent(page, ready);
  // After route content: network idle (500 ms without requests), then no long task for 1 s (at most 40 s).
  await waitForDos(page.waitForLoadState('networkidle', { timeout: 40_000 }).catch(() => undefined));
  await waitForDos(
    page.evaluate(
      () =>
        new Promise<void>((done) => {
          const m = (window as unknown as { __perf: { lastLong: number } }).__perf;
          const start = performance.now();
          const check = () => (performance.now() - Math.max(m.lastLong, start) > 1000 || performance.now() - start > 40_000 ? done() : setTimeout(check, 100));
          check();
        }),
    ),
  );
  const readyMs = Date.now() - t0 - 1000;
  if (profileDir) {
    const { profile } = await cdp.send('Profiler.stop');
    mkdirSync(profileDir, { recursive: true });
    writeFileSync(join(profileDir, `${name.replace(/\W+/g, '-')}.cpuprofile`), JSON.stringify(profile));
    topSelf(name, profile);
  }
  await waitForDos(page.waitForTimeout(1500)); // idle work (sound warm-up, prefetch) runs after the page is quiet
  // On a throttled network that idle prefetch is still downloading here; let it land (at most 60 s) so its bytes count.
  // A transfer that failed (network error, not a page cancel) will never finish: stop waiting and report it below.
  const pending = () => [...reqs.values()].some((r) => !r.complete && !r.failed && http(r));
  // Both waits share the 60 s. Progress notes go to stderr: verify:perf discards its children's stdout (the report) but shows stderr.
  let polls = 0;
  const settle = async () => {
    if (!pending() || polls >= 600) return;
    console.error(
      `${name}: waiting up to ${60 - polls / 10} s for ${[...reqs.values()].filter((r) => !r.complete && !r.failed && http(r)).length} transfer(s) still in flight`,
    );
    for (; polls < 600 && pending() && !anyFailed(); polls++) await page.waitForTimeout(100);
    if (pending()) console.error(anyFailed() ? `${name}: stopped waiting: a transfer failed` : `${name}: gave up waiting after ${polls / 10} s`);
  };
  await settle();
  const p = await page.evaluate(() => {
    const m = (
      window as unknown as {
        __perf: { lcp: number; cls: number; long: number[]; blobs: number; liveBlobs: Set<string>; workers: number; audio: number; bitmaps: number };
      }
    ).__perf;
    return {
      lcp: m.lcp,
      cls: m.cls,
      long: m.long,
      blobs: m.blobs,
      live: [...m.liveBlobs].reduce((s, k) => s + Number(k.split('|')[1]), 0),
      workers: m.workers,
      audio: m.audio,
      bitmaps: m.bitmaps,
    };
  });
  if (traceDir) {
    const done = await new Promise<{ stream?: string }>((res) => {
      cdp.once('Tracing.tracingComplete', res);
      void cdp.send('Tracing.end');
    });
    const stream = done.stream ?? '';
    let out = '';
    for (;;) {
      const r = await cdp.send('IO.read', { handle: stream });
      out += r.data;
      if (r.eof) break;
    }
    mkdirSync(traceDir, { recursive: true });
    writeFileSync(join(traceDir, `${name.replace(/\W+/g, '-')}.json`), out);
  }
  const m = await metric(cdp);
  // DOS boots Game-Maker after the initial quiet period. Count its copy-check guide and idle work,
  // while retaining the timing and page metrics captured at the original sampling point.
  if (dos) {
    if (anyFailed()) checkTransfers();
    await waitForDos(page.locator('.rs-page > .mpage').first().waitFor({ state: 'attached', timeout: 40_000 }), 'guide attachment');
    const hasGallery = await page.evaluate(() => typeof (globalThis as GalleryTraceWindow).__perf?.gallery?.then === 'function');
    if (!hasGallery)
      checkTransfers(`incompatible target ${url}: missing gallery-completion hook; this target may predate the hook. Use a matching tracer version`);
    // The guide can draw after four seconds, even between the catalog download and its follow-on pictures.
    await waitForDos(
      Promise.all([
        page.waitForFunction(() => (globalThis as GalleryTraceWindow).__perf?.gallery?.then(() => true), undefined, { timeout: 60_000 }),
        page.waitForTimeout(1500),
      ]),
      'guide gallery completion',
    );
  }
  // A transfer can start while the figures above are read: let it land too.
  await settle();
  const all = checkTransfers();
  const sum = (f: (r: (typeof all)[number]) => boolean) => all.filter(f).reduce((s, r) => s + r.bytes, 0) / 1024;
  const big = [...all].sort((a, b) => b.bytes - a.bytes)[0];
  return {
    page: name,
    requests: all.length,
    kb: Math.round(sum(() => true)),
    jsFiles: all.filter((r) => r.type === 'Script').length,
    jsKb: Math.round(sum((r) => r.type === 'Script')),
    imgKb: Math.round(sum((r) => r.type === 'Image')),
    readyMs,
    lcpMs: Math.round(p.lcp),
    cls: Math.round(p.cls * 1000) / 1000,
    longTasks: p.long.length,
    longestMs: Math.round(Math.max(0, ...p.long)),
    scriptMs: Math.round(m('ScriptDuration') * 1000),
    layoutMs: Math.round(m('LayoutDuration') * 1000),
    styleMs: Math.round(m('RecalcStyleDuration') * 1000),
    heapMb: Math.round(m('JSHeapUsedSize') / 1048576),
    nodes: m('Nodes'),
    listeners: m('JSEventListeners'),
    blobs: p.blobs,
    liveBlobKb: Math.round(p.live / 1024),
    workers: p.workers,
    audio: p.audio,
    bitmaps: p.bitmaps,
    biggest: big ? `${big.url.split('/').pop()?.slice(0, 40)} ${Math.round(big.bytes / 1024)} KB` : '',
  };
}

const srv = await target(5195);
const browser = await launch();
const only = arg('only')?.split(',');
const profileDir = arg('profile') ? resolve(arg('profile')!) : undefined;
const traceDir = arg('trace') ? resolve(arg('trace')!) : undefined;
/** One cold load of a page in its own context (closed afterwards, even when the trace throws). */
async function tracePage(name: string, path: string, ready?: string): Promise<Row> {
  // A first-visit service worker can claim even a fresh page and hide transfers from this CDP session.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.addInitScript(OBSERVE);
  // Home features a random game (homeCategories.ts pickFeatured) and fetches its zip, so home bytes swing by
  // hundreds of KB. The app has no URL or storage switch for it, so the trace gives every page a seeded
  // Math.random (mulberry32): the same game is featured on each run.
  await page.addInitScript(() => {
    let a = 0x9e3779b9;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  const cdp = await context.newCDPSession(page);
  try {
    // A missing map must fail the trace, rather than emit undefined bytes that pass a budget comparison.
    return await trace(page, cdp, name, srv.base + path, ready, traceDir, profileDir);
  } finally {
    await context.close();
  }
}

/**
 * Chromium drops every transfer in flight when the host's network changes (a link going up or down,
 * even one the page doesn't use), which says nothing about the site. Such changes come in bursts of a
 * few seconds, so a page whose load hit one is measured again, at most twice.
 */
async function tracePageSteady(name: string, path: string, ready?: string): Promise<Row> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await tracePage(name, path, ready);
    } catch (e) {
      if (attempt >= 2 || !(e instanceof Error) || !e.message.includes('ERR_NETWORK_CHANGED')) throw e;
      console.error(`${name}: the host's network changed mid-load (net::ERR_NETWORK_CHANGED); measuring the page again`);
    }
  }
}

const rows: Row[] = [];
try {
  for (const [name, path, ready] of TRACE_PAGES) {
    if (only && !only.some((o) => name.includes(o))) continue;
    rows.push(await tracePageSteady(name, path, ready));
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
} finally {
  await browser.close();
  srv.stop();
}

const out = resolve(arg('out') ?? '../.for-lewis/research/perf');
mkdirSync(out, { recursive: true });
const file = join(out, `trace-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`);
writeFileSync(file, JSON.stringify({ base: srv.base, ...perfConditions(), rows }, null, 2));
console.log('page | req | KB | js files/KB | ready ms | LCP | CLS | long (max) | script/layout/style ms | heap MB | live blobs KB | workers');
for (const r of rows)
  console.log(
    [
      r.page,
      r.requests,
      r.kb,
      `${r.jsFiles}/${r.jsKb}`,
      r.readyMs,
      r.lcpMs,
      r.cls,
      `${r.longTasks} (${r.longestMs})`,
      `${r.scriptMs}/${r.layoutMs}/${r.styleMs}`,
      r.heapMb,
      r.liveBlobKb,
      r.workers,
    ].join(' | '),
  );
console.log(`Report: ${file}`);
process.exit(0);
