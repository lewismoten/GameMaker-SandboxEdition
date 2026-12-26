// Page-load trace: opens each page of the site in a fresh headless Chromium (nothing saved), and
// reports requests and bytes, scripts fetched, time until quiet, LCP, CLS, long tasks, the main
// thread's time (script / layout / style), the heap, and what the page allocated (blob URLs left
// alive and their bytes, workers, audio contexts, bitmaps). Writes JSON, and with --trace a
// Chrome trace per page that opens in DevTools. Runs its own server; never 5173.
//   npm run perf:trace -- [--dist <scratch vite build>] [--port 5195] [--url http://…] [--throttle 4] [--network 4g|slow-4g] [--only desk,help] [--trace <folder>] [--profile <folder>] [--out <folder>]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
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

class HostNetworkChanged extends Error {}

type NetworkSession = Pick<CDPSession, 'on' | 'send'>;

interface WorkerTiming {
  url: string;
  decoded: number;
  bytes: number;
  endMs: number;
}

/** Stream observations to the tracer before a creator navigates or clears its public timing buffer. */
function observeWorkerTimings(session: NetworkSession, worker: boolean) {
  const binding = '__perfTraceWorkerTiming';
  const world = 'perfTraceWorkerTimings';
  const contexts = new Map<number, WorkerTiming[]>();
  const creators = new Map<string | undefined, WorkerTiming[]>();
  const source = `(() => {
    const record = entries => {
      for (const r of entries) {
        if (r.initiatorType === 'other' && r.encodedBodySize > 0 && r.responseEnd > 0)
          ${binding}(JSON.stringify({ url: r.name, decoded: r.decodedBodySize, bytes: r.encodedBodySize, endMs: performance.timeOrigin + r.responseEnd }));
      }
    };
    const observer = new PerformanceObserver(list => record(list.getEntries()));
    observer.observe({ type: 'resource', buffered: true });
    addEventListener('pagehide', () => record(observer.takeRecords()));
  })()`;
  // Network can announce an inline script's worker before Runtime announces the observer
  // world. Reserve this document's observations as soon as the navigation commits.
  if (worker) creators.set(undefined, []);
  else {
    session.on('Page.frameNavigated', ({ frame }) => creators.set(frame.id, []));
    session.on('Page.frameDetached', ({ frameId }) => creators.delete(frameId));
  }
  session.on('Runtime.bindingCalled', (e) => {
    if (e.name === binding) contexts.get(e.executionContextId)?.push(JSON.parse(e.payload) as WorkerTiming);
  });
  session.on('Runtime.executionContextCreated', ({ context }) => {
    if (!worker && context.name !== world) return;
    const frame = worker ? undefined : context.auxData?.frameId;
    const entries = creators.get(frame) ?? [];
    creators.set(frame, entries);
    contexts.set(context.id, entries);
    if (worker) void session.send('Runtime.evaluate', { uniqueContextId: context.uniqueId, expression: source }).catch(() => undefined);
  });
  session.on('Runtime.executionContextDestroyed', ({ executionContextId }) => contexts.delete(executionContextId));
  session.on('Runtime.executionContextsCleared', () => contexts.clear());
  // A short-lived target can disappear during setup. A missing observation fails the size lookup.
  void session.send('Runtime.addBinding', { name: binding, ...(worker ? {} : { executionContextName: world }) }).catch(() => undefined);
  if (!worker) void session.send('Page.addScriptToEvaluateOnNewDocument', { worldName: world, source, runImmediately: true }).catch(() => undefined);
  return creators;
}

/** Playwright enables Network on its dedicated-worker session before letting the worker run.
 * A second debugger can attach too late for a synchronous importScripts or the startup finish.
 * The local Chromium adapter in the pinned playwright-core exposes these sessions internally.
 * Keep that dependency here until newCDPSession accepts a dedicated Worker. */
function observeDosTargets(page: Page, observe: (session: NetworkSession, workerId?: string) => void) {
  interface ChromiumSession extends NetworkSession {
    _connection: { _sessions: Map<string, ChromiumSession> };
  }
  const local = page as Page & {
    _connection: { toImpl(page: Page): { delegate: { _mainFrameSession: { _client: ChromiumSession } } } };
  };
  function observeTarget(session: ChromiumSession, workerId?: string) {
    observe(session, workerId);
    session.on('Target.attachedToTarget', ({ sessionId, targetInfo }) => {
      if (targetInfo.type !== 'worker' && targetInfo.type !== 'iframe') return;
      const child = session._connection._sessions.get(sessionId);
      if (child) observeTarget(child, targetInfo.type === 'worker' ? targetInfo.targetId : undefined);
    });
  }
  observeTarget(local._connection.toImpl(page).delegate._mainFrameSession._client);
}

async function trace(page: Page, cdp: CDPSession, name: string, url: string, ready?: string, traceDir?: string, profileDir?: string): Promise<Row> {
  const dos = name === 'dos.html';
  const mainFrameId = dos ? (await cdp.send('Page.getFrameTree')).frameTree.frame.id : undefined;
  type Transfer = {
    url: string;
    type: string;
    bytes: number;
    complete: boolean;
    frameId?: string;
    status?: number;
    worker: boolean;
    errorCode?: string;
    startTicks: number;
    startMs: number;
    creator?: WorkerTiming[];
  };
  const reqs = new Map<string, Transfer>();
  const redirects: Transfer[] = [];
  const redirectedFrom = new Map<string, string>();
  type WorkerLoad = { transfer: Transfer; endTicks: number; needsBody: boolean; knownBody?: number };
  const workerGroups: { creator?: WorkerTiming[]; url: string; decoded: number; loads: WorkerLoad[] }[] = [];
  const http = (r: { url: string }) => /^https?:\/\//i.test(r.url);
  const fatalStatus = (r: Transfer) =>
    dos &&
    r.status !== undefined &&
    (r.status >= 500 || (r.status >= 400 && (r.worker || r.type === 'Script' || (r.type === 'Document' && r.frameId === mainFrameId))));
  const failed = (r: Transfer) => http(r) && (fatalStatus(r) || !!r.errorCode);
  let stopReadiness!: () => void;
  const transferFailed = new Promise<void>((resolve) => (stopReadiness = resolve));
  // Extra info can precede its request or arrive after a redirect. Only redirects marked
  // redirectHasExtraInfo consume a status; the next one belongs to the current hop.
  const extraStatuses = new Map<string, number[]>();
  const redirectExtraCount = new Map<string, number>();
  const blockedAwaitingStatus = new Map<string, () => void>();
  const finalExtraStatus = (id: string) => extraStatuses.get(id)?.[redirectExtraCount.get(id) ?? 0];
  function observeNetwork(session: NetworkSession, workerId?: string) {
    const creators = dos ? observeWorkerTimings(session, !!workerId) : undefined;
    session.on('Network.requestWillBeSent', (e) => {
      const previous = reqs.get(e.requestId);
      if (previous && e.redirectResponse) {
        previous.status = e.redirectResponse.status;
        previous.bytes = e.redirectResponse.encodedDataLength;
        previous.complete = true;
        redirects.push(previous);
        if (!redirectedFrom.has(e.requestId)) redirectedFrom.set(e.requestId, previous.url);
        if (e.redirectHasExtraInfo) redirectExtraCount.set(e.requestId, (redirectExtraCount.get(e.requestId) ?? 0) + 1);
      }
      reqs.set(e.requestId, {
        url: e.request.url,
        type: e.type ?? '',
        frameId: e.frameId,
        bytes: 0,
        complete: false,
        worker: !!workerId,
        startTicks: previous?.startTicks ?? e.timestamp,
        startMs: previous?.startMs ?? e.wallTime * 1000,
        creator: previous ? previous.creator : creators?.get(workerId ? undefined : e.frameId),
      });
    });
    session.on('Network.responseReceivedExtraInfo', (e) => {
      const statuses = extraStatuses.get(e.requestId) ?? [];
      statuses.push(e.statusCode);
      extraStatuses.set(e.requestId, statuses);
      if (finalExtraStatus(e.requestId) !== undefined) blockedAwaitingStatus.get(e.requestId)?.();
      const r = reqs.get(e.requestId);
      if (r && (r.errorCode || r.complete)) {
        r.status ??= finalExtraStatus(e.requestId);
        if (failed(r)) stopReadiness();
      }
    });
    // The worker reports its startup finish under the page's request id. In Chromium the
    // encoded total can contain only the headers, even when the whole script was delivered.
    let startup: { url: string; headers: number; encodedLength: number; identityEncoding: boolean; received: number } | undefined;
    session.on('Network.responseReceived', (e) => {
      const r = reqs.get(e.requestId);
      if (!r) return;
      r.type = e.type ?? r.type;
      r.frameId = e.frameId ?? r.frameId;
      r.status = e.response.status;
      r.bytes = Math.max(0, e.response.encodedDataLength ?? 0);
      if (workerId === e.requestId && !e.response.fromDiskCache) {
        const headers = Object.fromEntries(Object.entries(e.response.headers).map(([key, value]) => [key.toLowerCase(), String(value)]));
        startup = {
          url: redirectedFrom.get(e.requestId) ?? r.url,
          headers: r.bytes,
          encodedLength: Number(headers['content-length']) || 0,
          identityEncoding: !headers['content-encoding'] || headers['content-encoding'] === 'identity',
          received: 0,
        };
      }
      if (failed(r)) stopReadiness();
    });
    session.on('Network.loadingFinished', (e) => {
      const r = reqs.get(e.requestId);
      if (r && !r.complete && !blockedAwaitingStatus.has(e.requestId)) {
        r.status ??= finalExtraStatus(e.requestId);
        r.bytes = e.encodedDataLength;
        if (startup && e.requestId === workerId) {
          const body = startup.identityEncoding ? startup.received : startup.encodedLength;
          r.bytes = Math.max(r.bytes, startup.headers + body);
          if (startup.received) {
            const { url, received: decoded } = startup;
            const load = {
              transfer: r,
              endTicks: e.timestamp,
              needsBody: !startup.identityEncoding && r.bytes === startup.headers,
              knownBody: body || undefined,
            };
            const group = workerGroups.find((g) => g.creator === r.creator && g.url === url && g.decoded === decoded);
            if (group) group.loads.push(load);
            else workerGroups.push({ creator: r.creator, url, decoded, loads: [load] });
          }
        }
        r.complete = true;
        if (failed(r)) stopReadiness();
      }
    });
    session.on('Network.dataReceived', (e) => {
      const r = reqs.get(e.requestId);
      if (!r || r.complete) return;
      r.bytes += e.encodedDataLength;
      if (startup && e.requestId === workerId) startup.received += e.dataLength;
    });
    session.on('Network.loadingFailed', (e) => {
      const r = reqs.get(e.requestId);
      if (!r) return;
      const displayError = e.errorText === 'net::ERR_BLOCKED_BY_RESPONSE' || e.errorText === 'net::ERR_INVALID_RESPONSE';
      const finish = () => {
        r.status ??= finalExtraStatus(e.requestId);
        const optionalChild =
          dos && r.type === 'Document' && r.frameId !== undefined && r.frameId !== mainFrameId && r.status !== undefined && r.status >= 400 && r.status < 500;
        if (e.canceled || (optionalChild && displayError)) r.complete = true;
        else r.errorCode = e.errorText || 'unknown error';
        if (failed(r)) stopReadiness();
      };
      // The browser process can deliver the headers just after the renderer's block.
      // Give them a short chance to arrive, including when a responseReceived never comes.
      if (
        dos &&
        http(r) &&
        !e.canceled &&
        (displayError || e.errorText === 'net::ERR_BLOCKED_BY_ORB') &&
        r.status === undefined &&
        finalExtraStatus(e.requestId) === undefined
      ) {
        const done = () => {
          clearTimeout(timer);
          blockedAwaitingStatus.delete(e.requestId);
          finish();
        };
        const timer = setTimeout(done, 250);
        blockedAwaitingStatus.set(e.requestId, done);
      } else finish();
    });
  }
  if (dos) observeDosTargets(page, observeNetwork);
  else observeNetwork(cdp);
  const moduleErrors: string[] = [];
  page.on('console', (message) => {
    const diagnostic = message.text();
    if (dos && message.type() === 'error' && /module script/i.test(diagnostic) && /mime type/i.test(diagnostic))
      moduleErrors.push(`${message.location().url}: ${diagnostic}`);
  });
  function checkTransfers(readinessError?: string) {
    const all = [...redirects, ...reqs.values()];
    const failures = all.filter(failed);
    const incomplete = all.filter((r) => !r.complete && !failed(r) && http(r));
    const diagnostics = failures.map((r) => {
      const reason = [r.status !== undefined && r.status >= 400 ? `HTTP ${r.status}` : '', r.errorCode].filter(Boolean).join(', ');
      return `${r.url} (${reason})`;
    });
    const problems = [
      readinessError,
      readinessError && moduleErrors.length ? `module errors: ${moduleErrors.join(', ')}` : '',
      diagnostics.length ? `failed HTTP transfers: ${diagnostics.join(', ')}` : '',
      incomplete.length ? `incomplete HTTP transfers: ${incomplete.map((r) => r.url).join(', ')}` : '',
    ].filter(Boolean);
    if (problems.length) {
      const message = `${name}: ${problems.join('; ')}`;
      if (failures.length && failures.every((r) => !fatalStatus(r) && r.errorCode === 'net::ERR_NETWORK_CHANGED')) throw new HostNetworkChanged(message);
      throw new Error(message);
    }
    return all;
  }
  const anyFailed = () => [...redirects, ...reqs.values()].some(failed);
  async function waitForDos(work: Promise<unknown>, stage?: string) {
    try {
      if (!dos) return await work;
      await Promise.race([work, transferFailed]);
    } catch (error) {
      if (!dos && !anyFailed()) throw error;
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
  await waitForDos(waitForTraceContent(page, ready));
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
  const pending = () => [...reqs.values()].some((r) => !r.complete && !failed(r) && http(r));
  // Both waits share the 60 s. Progress notes go to stderr: verify:perf discards its children's stdout (the report) but shows stderr.
  let polls = 0;
  const settle = async () => {
    if (!pending() || polls >= 600) return;
    console.error(
      `${name}: waiting up to ${60 - polls / 10} s for ${[...reqs.values()].filter((r) => !r.complete && !failed(r) && http(r)).length} transfer(s) still in flight`,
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
  // A compressed startup script streamed without Content-Length can have a headers-only
  // CDP total. Its creator's Resource Timing entry has the actual encoded body size.
  for (const { url, decoded, creator, loads } of workerGroups) {
    if (!loads.some((load) => load.needsBody)) continue;
    const entries = creator?.filter((r) => r.url === url && r.decoded === decoded).sort((a, b) => a.endMs - b.endMs) ?? [];
    const ambiguous = () => new Error(`${name}: missing or ambiguous encoded worker-script size for ${url}`);
    if (entries.length !== loads.length) throw ambiguous();

    // Both clocks report milliseconds since the epoch. A response that ended before the next
    // request began cannot belong to it. Leave 1 ms for Chromium's coarsened performance clock.
    // The worker session's loadingFinished notification can lag even the worker's first message.
    loads.sort((a, b) => a.transfer.startTicks - b.transfer.startTicks);
    let latestEndTicks = -Infinity;
    let first = 0;
    for (let i = 0; i < loads.length; i++) {
      if (entries[i].endMs + 1 < loads[i].transfer.startMs) throw ambiguous();
      latestEndTicks = Math.max(latestEndTicks, loads[i].endTicks);
      const next = loads[i + 1];
      if (next && entries[i].endMs + 1 >= next.transfer.startMs) {
        // At the clock's precision limit, CDP can still prove the requests were serial.
        if (latestEndTicks > next.transfer.startTicks || entries[i].endMs === entries[i + 1].endMs) continue;
      }
      // This many completed responses account for exactly this many requests. Inside the
      // interval the assignments are ambiguous unless the body sizes are interchangeable.
      const remaining = entries.slice(first, i + 1);
      for (const load of loads.slice(first, i + 1)) {
        if (load.knownBody === undefined) continue;
        const match = remaining.findIndex((entry) => entry.bytes === load.knownBody);
        if (match < 0) throw ambiguous();
        remaining.splice(match, 1);
      }
      const bytes = remaining[0]?.bytes;
      if (remaining.some((entry) => entry.bytes !== bytes)) throw ambiguous();
      for (; first <= i; first++) {
        if (loads[first].needsBody) {
          if (bytes === undefined) throw ambiguous();
          loads[first].transfer.bytes += bytes;
        }
      }
    }
  }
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
      if (attempt >= 2 || !(e instanceof HostNetworkChanged)) throw e;
      console.error(`${name}: the host's network changed mid-load (net::ERR_NETWORK_CHANGED); measuring the page again`);
    }
  }
}

const rows: Row[] = [];
try {
  for (const [name, path, ready] of TRACE_PAGES) {
    if (only && !only.some((o) => name.includes(o))) continue;
    const dist = arg('dist');
    if (name === 'play.html no game' && dist && !arg('url') && !existsSync(resolve(dist, 'game'))) {
      console.log(`${name}: skipped (scratch build has no game/ directory)`);
      continue;
    }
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
