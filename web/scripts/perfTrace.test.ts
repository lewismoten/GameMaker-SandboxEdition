// Exercise the trace CLI's cold transfer sampling boundary with CDP network events.
import { EventEmitter } from 'node:events';
import { createServer, type RequestListener, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { idleWork, pageEvaluate, writeFileSync, selectedPage, guideReady, guideLocator, galleryReady, pageGoto, pageOn, existsSync } = vi.hoisted(() => ({
  idleWork: vi.fn(),
  selectedPage: { value: 'home', base: 'http://localhost', dist: undefined as string | undefined },
  guideReady: vi.fn(),
  galleryReady: vi.fn(),
  guideLocator: vi.fn(),
  pageGoto: vi.fn(),
  pageOn: vi.fn(),
  pageEvaluate: vi.fn((_callback: () => unknown): unknown => ({ long: [], cls: 0 })),
  writeFileSync: vi.fn(),
  existsSync: vi.fn(),
}));
const cdp = Object.assign(new EventEmitter(), {
  send: async (method: string) => (method === 'Page.getFrameTree' ? { frameTree: { frame: { id: 'main' } } } : { metrics: [] }),
});
vi.mock('node:fs', () => ({ existsSync, mkdirSync: vi.fn(), writeFileSync }));
vi.mock('./perfLib', () => ({
  arg: (name: string) => (name === 'only' ? selectedPage.value : name === 'dist' ? selectedPage.dist : undefined),
  applySlowdown: vi.fn(),
  perfConditions: () => ({ throttle: 4, network: '4g' }),
  OBSERVE: '',
  target: () => ({ base: selectedPage.base, stop: vi.fn() }),
  launch: vi.fn(() => ({
    close: vi.fn(),
    newContext: () => ({
      close: vi.fn(),
      newCDPSession: () => cdp,
      newPage: () => ({
        _connection: { toImpl: () => ({ delegate: { _mainFrameSession: { _client: cdp } } }) },
        addInitScript: vi.fn(),
        goto: pageGoto,
        on: pageOn,
        locator: guideLocator,
        waitForFunction: galleryReady,
        waitForLoadState: vi.fn().mockRejectedValue(new Error('Network idle timed out')),
        waitForTimeout: idleWork,
        evaluate: pageEvaluate,
      }),
    }),
  })),
}));

function request(id: string, url: string, type?: string) {
  cdp.emit('Network.requestWillBeSent', { requestId: id, request: { url }, type });
}

function response(id: string, type: string, status: number, frameId = 'main') {
  cdp.emit('Network.responseReceived', { requestId: id, type, frameId, response: { status } });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  pageGoto.mockResolvedValue(undefined);
  guideLocator.mockImplementation(() => ({ first: () => ({ waitFor: guideReady }) }));
  selectedPage.value = 'home';
  selectedPage.base = 'http://localhost';
  selectedPage.dist = undefined;
  cdp.removeAllListeners();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('Trace exited successfully');
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('skips the no-game row when a scratch build has no game directory', async () => {
  selectedPage.value = 'play.html no game';
  selectedPage.dist = '/scratch';
  existsSync.mockReturnValue(false);
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(existsSync).toHaveBeenCalledWith('/scratch/game');
  expect(pageGoto).not.toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith('play.html no game: skipped (scratch build has no game/ directory)');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows).toEqual([]);
});

it('still fails a missing manifest transfer when the game directory exists', async () => {
  selectedPage.value = 'play.html no game';
  selectedPage.dist = '/scratch';
  existsSync.mockReturnValue(true);
  idleWork.mockImplementationOnce(() => {
    request('manifest', 'http://localhost/game/manifest.json');
    cdp.emit('Network.loadingFailed', { requestId: 'manifest', errorText: 'net::ERR_FILE_NOT_FOUND' });
  });
  await expect(import('./perfTrace')).rejects.toThrow('failed HTTP transfers: http://localhost/game/manifest.json (net::ERR_FILE_NOT_FOUND)');
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('rejects the sample with every incomplete HTTP URL before writing a report', async () => {
  idleWork.mockImplementationOnce(() => {
    request('1', 'http://localhost/game.zip');
    request('2', 'https://localhost/sound.wav');
  });
  await expect(import('./perfTrace')).rejects.toThrow(/http:\/\/localhost\/game\.zip[\s\S]*https:\/\/localhost\/sound\.wav/);
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('waits for idle transfers that finish after the idle allowance', async () => {
  idleWork.mockImplementationOnce(() => request('1', 'http://localhost/walkthrough.json.gz'));
  idleWork.mockImplementationOnce(() => undefined);
  idleWork.mockImplementationOnce(() => cdp.emit('Network.loadingFinished', { requestId: '1', encodedDataLength: 4096 }));
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(idleWork).toHaveBeenCalledTimes(3);
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 1, kb: 4 }] });
});

it('counts the bytes of a transfer the page canceled, but rejects one that failed (still-pending ones stay "incomplete")', async () => {
  idleWork.mockImplementationOnce(() => {
    request('1', 'http://localhost/walkthrough.json.gz');
    cdp.emit('Network.dataReceived', { requestId: '1', encodedDataLength: 1024 });
    cdp.emit('Network.loadingFailed', { requestId: '1', errorText: 'net::ERR_ABORTED', canceled: true });
    request('2', 'http://localhost/game.zip');
    cdp.emit('Network.loadingFailed', { requestId: '2', errorText: 'net::ERR_CONNECTION_RESET' });
  });
  await expect(import('./perfTrace')).rejects.toThrow(/failed HTTP transfers: http:\/\/localhost\/game\.zip \(net::ERR_CONNECTION_RESET\)$/);
  vi.resetModules();
  cdp.removeAllListeners();
  writeFileSync.mockClear();
  idleWork.mockImplementationOnce(() => {
    request('1', 'http://localhost/walkthrough.json.gz');
    cdp.emit('Network.dataReceived', { requestId: '1', encodedDataLength: 2048 });
    cdp.emit('Network.loadingFailed', { requestId: '1', errorText: 'net::ERR_ABORTED', canceled: true });
  });
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 1, kb: 2 }] });
});

it('accepts finished transfers including zero bytes and ignores pending local URLs for completeness', async () => {
  idleWork.mockImplementationOnce(() => {
    request('1', 'http://localhost/game.zip');
    request('2', 'http://localhost/empty');
    request('3', 'blob:http://localhost/preview');
    cdp.emit('Network.loadingFinished', { requestId: '1', encodedDataLength: 2048 });
    cdp.emit('Network.loadingFinished', { requestId: '2', encodedDataLength: 0 });
  });
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ throttle: 4, network: '4g', rows: [{ requests: 3, kb: 2 }] });
});

it('fails fast, naming the failed request and why, instead of waiting out the 60 s allowance', async () => {
  idleWork.mockImplementationOnce(() => {
    request('1', 'http://localhost/game.zip');
    cdp.emit('Network.loadingFailed', { requestId: '1', errorText: 'net::ERR_CONNECTION_RESET' });
  });
  await expect(import('./perfTrace')).rejects.toThrow(/failed HTTP transfers: http:\/\/localhost\/game\.zip \(net::ERR_CONNECTION_RESET\)/);
  // The 1.5 s idle allowance, then no polling: before the fix this was 1 + 600 waits.
  expect(idleWork.mock.calls.length).toBeLessThan(5);
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('names a still-pending transfer beside the failed one, and does not claim it waited 60 s', async () => {
  idleWork.mockImplementationOnce(() => {
    request('1', 'http://localhost/game.zip');
    cdp.emit('Network.loadingFailed', { requestId: '1', errorText: 'net::ERR_CONNECTION_RESET' });
    request('2', 'http://localhost/slow.wav');
  });
  await expect(import('./perfTrace')).rejects.toThrow(
    /failed HTTP transfers: http:\/\/localhost\/game\.zip \(net::ERR_CONNECTION_RESET\); incomplete HTTP transfers: http:\/\/localhost\/slow\.wav$/,
  );
  const logs = vi.mocked(console.error).mock.calls.map((c) => String(c[0]));
  expect(logs).toContain('home: stopped waiting: a transfer failed');
  expect(logs.some((l) => l.includes('gave up'))).toBe(false);
  expect(idleWork).toHaveBeenCalledTimes(1);
});

it('says it gave up only after the full 60 s wait', async () => {
  idleWork.mockImplementationOnce(() => request('1', 'http://localhost/slow.wav'));
  await expect(import('./perfTrace')).rejects.toThrow(/incomplete HTTP transfers: http:\/\/localhost\/slow\.wav$/);
  expect(idleWork).toHaveBeenCalledTimes(601);
  expect(vi.mocked(console.error).mock.calls.map((c) => String(c[0]))).toContain('home: gave up waiting after 60 s');
});

it('waits for a transfer the page starts after the first wait, and counts it', async () => {
  // the first evaluate is the long-task wait; the second reads the figures, after the first wait for transfers
  pageEvaluate
    .mockImplementationOnce(() => ({ long: [], cls: 0 }))
    .mockImplementationOnce(() => {
      request('9', 'http://localhost/gm/index.json');
      return { long: [], cls: 0 };
    });
  idleWork
    .mockImplementationOnce(() => undefined)
    .mockImplementationOnce(() => cdp.emit('Network.loadingFinished', { requestId: '9', encodedDataLength: 4096 }));
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 1, kb: 4 }] });
});

it('measures a page again when the host network changed mid-load, and counts only the clean load', async () => {
  idleWork.mockImplementationOnce(() => {
    request('1', 'http://localhost/a.js');
    cdp.emit('Network.loadingFailed', { requestId: '1', errorText: 'net::ERR_NETWORK_CHANGED' });
  });
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(vi.mocked(console.error).mock.calls.map((c) => String(c[0]))).toContain(
    "home: the host's network changed mid-load (net::ERR_NETWORK_CHANGED); measuring the page again",
  );
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 0 }] });
});

it('keeps a 404 for a script named ERR_NETWORK_CHANGED.js on the first load', async () => {
  selectedPage.value = 'dos.html';
  pageGoto
    .mockImplementationOnce(async () => {
      request('script', 'http://localhost/ERR_NETWORK_CHANGED.js', 'Script');
      response('script', 'Script', 404);
    })
    .mockImplementationOnce(async () => {
      request('script', 'http://localhost/ERR_NETWORK_CHANGED.js', 'Script');
      response('script', 'Script', 200);
      cdp.emit('Network.loadingFinished', { requestId: 'script', encodedDataLength: 10 });
    });
  try {
    await expect(import('./perfTrace')).rejects.toThrow('http://localhost/ERR_NETWORK_CHANGED.js (HTTP 404)');
    expect(pageGoto).toHaveBeenCalledOnce();
    expect(writeFileSync).not.toHaveBeenCalled();
  } finally {
    pageGoto.mockReset();
  }
});

it('gives up after the third load in a row hits a network change', async () => {
  const fail = () => {
    request('1', 'http://localhost/a.js');
    cdp.emit('Network.loadingFailed', { requestId: '1', errorText: 'net::ERR_NETWORK_CHANGED' });
  };
  idleWork.mockImplementationOnce(fail).mockImplementationOnce(fail).mockImplementationOnce(fail);
  await expect(import('./perfTrace')).rejects.toThrow(/failed HTTP transfers: http:\/\/localhost\/a\.js \(net::ERR_NETWORK_CHANGED\)/);
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('leaves no injected transfer behind for a later test', async () => {
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 0 }] });
});

it('includes the delayed DOS copy-check guide before counting transfers', async () => {
  selectedPage.value = 'dos.html';
  guideReady.mockImplementationOnce(() => {
    request('guide', 'http://localhost/guide.js');
    cdp.emit('Network.loadingFinished', { requestId: 'guide', encodedDataLength: 4096 });
  });
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(guideReady).toHaveBeenCalledWith({ state: 'attached', timeout: 40_000 });
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 1, kb: 4 }] });
});

it.each([false, true])('counts every gallery download hop and its bytes (redirect = %s, Q685)', async (redirect) => {
  selectedPage.value = 'dos.html';
  guideReady.mockImplementationOnce(() => {
    request('gallery', 'http://localhost/gallery', 'Fetch');
    if (redirect) {
      cdp.emit('Network.requestWillBeSent', {
        requestId: 'gallery',
        request: { url: 'http://localhost/final' },
        type: 'Fetch',
        redirectResponse: { status: 302, encodedDataLength: 1024 },
      });
    }
    response('gallery', 'Fetch', 200);
    cdp.emit('Network.loadingFinished', { requestId: 'gallery', encodedDataLength: 131072 });
  });
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: redirect ? 2 : 1, kb: redirect ? 129 : 128 }] });
});

it('rejects a missing DOS entry document before waiting for its guide (Q686)', async () => {
  selectedPage.value = 'dos.html';
  vi.useFakeTimers();
  const start = Date.now();
  pageGoto.mockImplementationOnce(async () => {
    request('document', 'http://localhost/dos.html', 'Document');
    response('document', 'Document', 404);
    cdp.emit('Network.loadingFinished', { requestId: 'document', encodedDataLength: 100 });
    return { status: () => 404, url: () => 'http://localhost/dos.html' };
  });
  await expect(import('./perfTrace')).rejects.toThrow('dos.html: failed HTTP transfers: http://localhost/dos.html (HTTP 404)');
  expect(Date.now() - start).toBeLessThan(1000);
  expect(guideReady).not.toHaveBeenCalled();
  expect(idleWork).not.toHaveBeenCalled();
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('counts the entry page and a missing child frame in a successful DOS trace', async () => {
  selectedPage.value = 'dos.html';
  pageGoto.mockImplementationOnce(async () => {
    request('entry', 'http://localhost/dos.html', 'Document');
    response('entry', 'Document', 200);
    cdp.emit('Network.loadingFinished', { requestId: 'entry', encodedDataLength: 4096 });
    request('iframe', 'http://localhost/optional', 'Document');
    response('iframe', 'Document', 404, 'child');
    cdp.emit('Network.loadingFinished', { requestId: 'iframe', encodedDataLength: 2048 });
    return { status: () => 200, url: () => 'http://localhost/dos.html' };
  });
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ page: 'dos.html', requests: 2, kb: 6 }] });
});

it.each(['net::ERR_INVALID_RESPONSE', 'net::ERR_CONNECTION_RESET'])('accounts for a missing child document with %s', async (errorText) => {
  selectedPage.value = 'dos.html';
  guideReady.mockImplementationOnce(() => {
    request('child', 'http://localhost/child', 'Document');
    response('child', 'Document', 404, 'child-frame');
    cdp.emit('Network.dataReceived', { requestId: 'child', encodedDataLength: 2048 });
    cdp.emit('Network.loadingFailed', { requestId: 'child', errorText });
  });
  if (errorText === 'net::ERR_CONNECTION_RESET') {
    await expect(import('./perfTrace')).rejects.toThrow('http://localhost/child (HTTP 404, net::ERR_CONNECTION_RESET)');
    expect(writeFileSync).not.toHaveBeenCalled();
  } else {
    await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
    expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({ requests: 1, kb: 2 });
  }
});

it('rejects a DOS entry 404 while navigation is pending, even when the image request comes later (Q688)', async () => {
  selectedPage.value = 'dos.html';
  vi.useFakeTimers();
  const start = Date.now();
  let navigationSettled = false;
  pageGoto.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        setTimeout(() => {
          request('document', 'http://localhost/dos.html', 'Document');
          response('document', 'Document', 404);
          cdp.emit('Network.loadingFinished', { requestId: 'document', encodedDataLength: 100 });
        }, 100);
        setTimeout(() => request('picture', 'http://localhost/hang.png', 'Image'), 200);
        // The document finished, but goto still waits for the image's load event.
        setTimeout(() => {
          navigationSettled = true;
          reject(new Error('page.goto: Timeout 30000ms exceeded'));
        }, 30_000);
      }),
  );
  let diagnostic: unknown;
  const run = import('./perfTrace').catch((error: unknown) => (diagnostic = error));
  try {
    await vi.waitFor(() => expect(pageGoto).toHaveBeenCalled(), { interval: 1 });
    await vi.advanceTimersByTimeAsync(100);
    await vi.waitFor(() => expect(diagnostic).toBeInstanceOf(Error), { interval: 1 });
    expect(diagnostic).toHaveProperty('message', expect.stringContaining('http://localhost/dos.html (HTTP 404)'));
    expect(Date.now() - start).toBeLessThan(1000);
    expect(navigationSettled).toBe(false);
    expect(guideReady).not.toHaveBeenCalled();
    expect(idleWork).not.toHaveBeenCalled();
    expect(writeFileSync).not.toHaveBeenCalled();
  } finally {
    // Settle the navigation even on a failing run so it cannot leak into later tests.
    await vi.advanceTimersByTimeAsync(30_000);
    await run;
  }
});

it('reports a redirected DOS entry 404 alongside a transfer already in flight', async () => {
  selectedPage.value = 'dos.html';
  pageGoto.mockImplementationOnce(() => {
    request('entry', 'http://localhost/dos.html', 'Document');
    cdp.emit('Network.requestWillBeSent', {
      requestId: 'entry',
      request: { url: 'http://localhost/missing.html' },
      type: 'Document',
      redirectResponse: { status: 302, encodedDataLength: 100 },
    });
    request('picture', 'http://localhost/hang.png', 'Image');
    response('entry', 'Document', 404);
    return new Promise(() => {});
  });
  await expect(import('./perfTrace')).rejects.toThrow(
    'dos.html: failed HTTP transfers: http://localhost/missing.html (HTTP 404); incomplete HTTP transfers: http://localhost/hang.png',
  );
  expect(writeFileSync).not.toHaveBeenCalled();
});

it.each(['home', 'dos.html'])('preserves the navigation timeout for %s', async (name) => {
  selectedPage.value = name;
  pageGoto.mockImplementationOnce(() => {
    request('document', `http://localhost/${name}`, 'Document');
    return Promise.reject(new Error('page.goto: Timeout 30000ms exceeded'));
  });
  const diagnostic =
    name === 'dos.html'
      ? 'dos.html: page.goto: Timeout 30000ms exceeded; incomplete HTTP transfers: http://localhost/dos.html'
      : 'page.goto: Timeout 30000ms exceeded';
  await expect(import('./perfTrace')).rejects.toThrow(new Error(diagnostic));
  expect(guideReady).not.toHaveBeenCalled();
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('stops DOS navigation when a transfer fails before navigation settles', async () => {
  selectedPage.value = 'dos.html';
  pageGoto.mockImplementationOnce(() => {
    request('script', 'http://localhost/boot.js', 'Script');
    response('script', 'Script', 404);
    return new Promise(() => {});
  });
  await expect(import('./perfTrace')).rejects.toThrow('http://localhost/boot.js (HTTP 404)');
  expect(guideReady).not.toHaveBeenCalled();
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('includes Chromium’s MIME rejection for a module served as HTTP 200 HTML in the guide diagnostic (Q687)', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://localhost:6110/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: route.request().url().endsWith('/regSide.js')
          ? '<html>Missing module</html>'
          : '<script>import("/regSide.js").catch(() => { document.title = "Import rejected"; });</script>',
      }),
    );
    selectedPage.value = 'dos.html';
    pageOn.mockImplementation((event, handler) => page.on(event, handler));
    pageGoto.mockImplementationOnce(async () => {
      const navigation = await page.goto('http://localhost:6110/dos.html');
      await page.waitForFunction(() => document.title === 'Import rejected');
      request('module', 'http://localhost:6110/regSide.js', 'Script');
      response('module', 'Script', 200);
      cdp.emit('Network.loadingFinished', { requestId: 'module', encodedDataLength: 100 });
      return navigation;
    });
    guideReady.mockRejectedValueOnce(new Error('Timeout 40000ms exceeded waiting for .rs-page > .mpage'));
    await expect(import('./perfTrace')).rejects.toThrow(
      /guide attachment: Timeout 40000ms.*module errors: http:\/\/localhost:6110\/regSide\.js:.*module script.*MIME type.*text\/html/i,
    );
    expect(writeFileSync).not.toHaveBeenCalled();
  } finally {
    pageOn.mockReset();
    pageGoto.mockReset();
    await browser.close();
  }
});

it('counts guide transfers that start after the DOS loading placeholder and an idle gap (Q677)', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<div class="rs-page"><p class="rs-loading">Opening the guide…</p></div>');
    selectedPage.value = 'dos.html';
    guideLocator.mockImplementation((selector: string) => page.locator(selector));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    idleWork.mockImplementation((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    // Handle the CLI's deliberate exit immediately, including when the old locator samples too early.
    const run = import('./perfTrace').catch((error: unknown) => error);
    await vi.waitFor(() => expect(guideLocator).toHaveBeenCalled(), { timeout: 10_000 });
    expect(await page.locator('.rs-loading').count()).toBe(1);
    // No transfer is pending for longer than the old 1.5 s allowance after attachment.
    await vi.advanceTimersByTimeAsync(3000);
    request('gallery', 'http://localhost/gallery.zip');
    // dosManualPages can finish its gallery timeout and draw while the gallery transfer is still pending.
    await page.setContent('<div class="rs-page"><section class="mpage">Guide page</section></div>');
    cdp.emit('Network.loadingFinished', { requestId: 'gallery', encodedDataLength: 8192 });
    await vi.waitFor(() => expect(writeFileSync).toHaveBeenCalled(), { timeout: 10_000 });
    expect(await run).toEqual(new Error('Trace exited successfully'));
    expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 1, kb: 8 }] });
  } finally {
    vi.useRealTimers();
    idleWork.mockReset();
    await browser.close();
  }
});

it.each(['before', 'during'])('retries a DOS regSide import that fails %s guide readiness (Q678)', async (when) => {
  selectedPage.value = 'dos.html';
  vi.useFakeTimers();
  const start = Date.now();
  let loads = 0;
  pageGoto.mockImplementation(async () => {
    loads++;
  });
  const failImport = () => {
    request('regSide', 'http://localhost/regSide.js');
    cdp.emit('Network.loadingFailed', { requestId: 'regSide', errorText: 'net::ERR_NETWORK_CHANGED' });
  };
  if (when === 'before') idleWork.mockImplementationOnce(failImport);
  guideReady.mockImplementation(() => {
    if (loads > 1) {
      request('regSide', 'http://localhost/regSide.js');
      cdp.emit('Network.loadingFinished', { requestId: 'regSide', encodedDataLength: 4096 });
      return Promise.resolve();
    }
    return new Promise<void>((_resolve, reject) => {
      if (when === 'during') setTimeout(failImport, 100);
      // The failed lazy import never attaches a guide; only the locator timeout can end this wait.
      setTimeout(() => reject(new Error('Guide attachment timed out after 40000 ms')), 40_000);
    });
  });
  const run = import('./perfTrace').catch((error: unknown) => error);
  try {
    await vi.waitFor(() => expect(guideReady).toHaveBeenCalled(), { interval: 1 });
    await vi.advanceTimersByTimeAsync(100);
    await vi.waitFor(() => expect(writeFileSync).toHaveBeenCalled(), { interval: 1 });
    expect(await run).toEqual(new Error('Trace exited successfully'));
    expect(loads).toBe(2);
    expect(Date.now() - start).toBeLessThan(1000);
    expect(console.error).toHaveBeenCalledWith("dos.html: the host's network changed mid-load (net::ERR_NETWORK_CHANGED); measuring the page again");
    expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 1, kb: 4 }] });
  } finally {
    // Also finish the old implementation's locator on a red run, so it cannot leak into another test.
    await vi.advanceTimersByTimeAsync(40_000);
    await run;
    guideReady.mockReset();
    pageGoto.mockReset();
  }
});

it('counts the picture fetched after catalog processing and the guide fallback (Q680)', async () => {
  selectedPage.value = 'dos.html';
  vi.useFakeTimers();
  vi.stubGlobal('__perf', {});
  const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  idleWork.mockImplementationOnce(() => undefined).mockImplementation(delay);
  vi.doMock('../src/project/files', () => ({
    loadLeanGameList: async () => {
      request('catalog', 'http://localhost/games/catalog.json', 'Fetch');
      await delay(6000);
      cdp.emit('Network.loadingFinished', { requestId: 'catalog', encodedDataLength: 2048 });
      // No request is in flight here, and the guide has already drawn without the pictures.
      await delay(500);
      return [{ id: 'maximus', title: 'Maximus', original: { box: { shots: [['level.map', 0, 0]] } } }];
    },
  }));
  vi.doMock('../src/gfx/frameShot', () => ({
    boxShot: async () => {
      request('picture', 'http://localhost/games/shots/level.png', 'Image');
      await delay(100);
      cdp.emit('Network.loadingFinished', { requestId: 'picture', encodedDataLength: 131072 });
      return {};
    },
  }));
  try {
    const { sandboxShots } = await import('../src/gfx/sandboxShots');
    guideReady.mockImplementationOnce(() => {
      void sandboxShots();
      return delay(4000);
    });
    pageEvaluate
      .mockImplementationOnce(() => ({ long: [], cls: 0 }))
      .mockImplementationOnce(() => ({ long: [], cls: 0 }))
      .mockImplementationOnce((predicate) => predicate());
    galleryReady.mockImplementationOnce((predicate: () => Promise<boolean>) => predicate());
    const run = import('./perfTrace').catch((error: unknown) => error);
    await vi.waitFor(() => expect(guideReady).toHaveBeenCalled(), { timeout: 5000, interval: 1 });
    await vi.advanceTimersByTimeAsync(6100);
    expect(writeFileSync).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await run).toEqual(new Error('Trace exited successfully'));
    expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 2, kb: 130, imgKb: 128 }] });
  } finally {
    idleWork.mockReset();
    vi.unstubAllGlobals();
    vi.doUnmock('../src/project/files');
    vi.doUnmock('../src/gfx/frameShot');
  }
});

it('rejects a gallery still unsettled at its deadline even with no pending HTTP transfer (Q680)', async () => {
  selectedPage.value = 'dos.html';
  galleryReady.mockRejectedValueOnce(new Error('Timeout 60000ms exceeded'));
  await expect(import('./perfTrace')).rejects.toThrow(/guide gallery completion.*Timeout 60000ms/);
  expect(galleryReady).toHaveBeenCalledWith(expect.any(Function), undefined, { timeout: 60_000 });
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('reports a script 404 immediately even when Chromium cancels the failed import (Q681)', async () => {
  selectedPage.value = 'dos.html';
  guideReady.mockImplementationOnce(() => {
    request('guide', 'http://localhost/regSide.js', 'Script');
    response('guide', 'Script', 404);
    cdp.emit('Network.loadingFailed', { requestId: 'guide', errorText: 'net::ERR_ABORTED', canceled: true });
    return new Promise<void>(() => {});
  });
  await expect(import('./perfTrace')).rejects.toThrow('http://localhost/regSide.js (HTTP 404)');
  expect(writeFileSync).not.toHaveBeenCalled();
});

it.each(['before', 'after'])('rejects a finished gallery fetch returning 503 %s guide attachment (Q681)', async (when) => {
  selectedPage.value = 'dos.html';
  const failGallery = () => {
    request('catalog', 'http://localhost/games/catalog.json', 'Fetch');
    response('catalog', 'Fetch', 503);
    cdp.emit('Network.loadingFinished', { requestId: 'catalog', encodedDataLength: 83 });
  };
  if (when === 'before') guideReady.mockImplementationOnce(failGallery);
  else galleryReady.mockImplementationOnce(failGallery);
  await expect(import('./perfTrace')).rejects.toThrow('http://localhost/games/catalog.json (HTTP 503)');
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('accepts intentional cancellations, revoked blobs, and optional missing pictures during guide readiness (Q681)', async () => {
  selectedPage.value = 'dos.html';
  guideReady.mockImplementationOnce(() => {
    request('stream', 'http://localhost/stream', 'Fetch');
    response('stream', 'Fetch', 200);
    cdp.emit('Network.dataReceived', { requestId: 'stream', encodedDataLength: 2048 });
    cdp.emit('Network.loadingFailed', { requestId: 'stream', errorText: 'net::ERR_ABORTED', canceled: true });
    request('local', 'blob:http://localhost/local', 'Fetch');
    cdp.emit('Network.loadingFailed', { requestId: 'local', errorText: 'net::ERR_FILE_NOT_FOUND', canceled: false });
    request('picture', 'http://localhost/optional.png', 'Image');
    response('picture', 'Image', 404);
    cdp.emit('Network.loadingFinished', { requestId: 'picture', encodedDataLength: 0 });
  });
  await expect(import('./perfTrace')).rejects.toThrow('Trace exited successfully');
  expect(JSON.parse(String(writeFileSync.mock.calls[0][1]))).toMatchObject({ rows: [{ requests: 3, kb: 2 }] });
});

it.each([false, true])('rejects an HTTP 200 catalog with truncated JSON before gallery recovery hides it (dev = %s, Q683)', async (dev) => {
  selectedPage.value = 'dos.html';
  vi.stubEnv('DEV', dev);
  vi.stubGlobal('__perf', {});
  const catalog = dev ? './games/index.json' : './games/catalog.json';
  vi.stubGlobal('fetch', (url: string) => {
    expect(url).toBe(catalog);
    request('catalog', new URL(url, 'http://localhost/dos.html').href, 'Fetch');
    response('catalog', 'Fetch', 200);
    cdp.emit('Network.loadingFinished', { requestId: 'catalog', encodedDataLength: 1 });
    return Promise.resolve(new Response('[', { status: 200, headers: { 'content-type': 'application/json' } }));
  });
  try {
    const { sandboxShots } = await import('../src/gfx/sandboxShots');
    guideReady.mockImplementationOnce(async () => {
      // The guide still draws without pictures; only the trace must reject the load.
      expect(await sandboxShots()).toEqual([]);
    });
    pageEvaluate
      .mockImplementationOnce(() => ({ long: [], cls: 0 }))
      .mockImplementationOnce(() => ({ long: [], cls: 0 }))
      .mockImplementationOnce((predicate) => predicate());
    galleryReady.mockImplementationOnce((predicate: () => Promise<boolean>) => predicate());
    await expect(import('./perfTrace')).rejects.toThrow(new RegExp(`guide gallery completion.*${catalog.slice(1)}: SyntaxError:.*JSON`, 'i'));
    expect(galleryReady).toHaveBeenCalled();
    expect(writeFileSync).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it('fails fast naming an incompatible target whose gallery loader never publishes the hook (Q684)', async () => {
  selectedPage.value = 'dos.html';
  vi.useFakeTimers();
  vi.stubGlobal('__perf', {});
  const start = Date.now();
  // A healthy older loader finishes before the guide attaches but has no instrumentation hook.
  const olderGalleryLoader = vi.fn(async () => []);
  guideReady.mockImplementationOnce(olderGalleryLoader);
  pageEvaluate
    .mockImplementationOnce(() => ({ long: [], cls: 0 }))
    .mockImplementationOnce(() => ({ long: [], cls: 0 }))
    .mockImplementationOnce((predicate) => predicate());
  galleryReady.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => setTimeout(() => reject(new Error('Timeout 60000ms exceeded')), 60_000)));
  try {
    const run = import('./perfTrace').catch((error: unknown) => error);
    // Give the old implementation its whole timeout as well, so a red run cannot hang or leak.
    await vi.waitFor(
      async () => {
        expect(await Promise.race([run, Promise.resolve(undefined)])).toBeInstanceOf(Error);
      },
      { interval: 1 },
    );
    expect(await run).toEqual(
      expect.objectContaining({
        message: expect.stringMatching(/incompatible target http:\/\/localhost\/dos\.html.*gallery-completion hook.*matching tracer version/),
      }),
    );
    expect(olderGalleryLoader).toHaveBeenCalledOnce();
    expect(galleryReady).not.toHaveBeenCalled();
    expect(Date.now() - start).toBeLessThan(1000);
    expect(writeFileSync).not.toHaveBeenCalled();
  } finally {
    await vi.advanceTimersByTimeAsync(60_000);
    vi.unstubAllGlobals();
  }
});

it.each([true, false])('keeps the guide timeout and reports any pending import (pending = %s, Q682)', async (pending) => {
  selectedPage.value = 'dos.html';
  const timeout = 'Timeout 40000ms exceeded waiting for .rs-page > .mpage';
  guideReady.mockImplementationOnce(() => {
    if (pending) request('guide', 'http://localhost/regSide.js', 'Script');
    return Promise.reject(new Error(timeout));
  });
  const message = `dos.html: guide attachment: ${timeout}` + (pending ? '; incomplete HTTP transfers: http://localhost/regSide.js' : '');
  await expect(import('./perfTrace')).rejects.toThrow(new Error(message));
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('includes failed and pending HTTP URLs when the guide timeout coincides with a transfer failure (Q682)', async () => {
  selectedPage.value = 'dos.html';
  guideReady.mockImplementationOnce(() => {
    request('guide', 'http://localhost/regSide.js', 'Script');
    request('picture', 'http://localhost/picture.png', 'Image');
    cdp.emit('Network.loadingFailed', { requestId: 'picture', errorText: 'net::ERR_CONNECTION_RESET' });
    return Promise.reject(new Error('Timeout 40000ms exceeded waiting for .rs-page > .mpage'));
  });
  await expect(import('./perfTrace')).rejects.toThrow(
    /Timeout 40000ms.*\.mpage; failed HTTP transfers: http:\/\/localhost\/picture\.png \(net::ERR_CONNECTION_RESET\); incomplete HTTP transfers: http:\/\/localhost\/regSide\.js/,
  );
  expect(writeFileSync).not.toHaveBeenCalled();
});

// Exercise Chromium's real page and worker sessions against loopback HTTP, including raw extra-info events.
async function browserTrace(serve: RequestListener, check: (base: string, run: Promise<unknown>) => Promise<void>) {
  const server = createServer(serve);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const browser = await chromium.launch();
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      selectedPage.base = base;
      selectedPage.value = 'dos.html';
      const { launch } = await import('./perfLib');
      vi.mocked(launch).mockResolvedValueOnce(browser);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Chromium trace exceeded the fixture deadline')), 12_000);
      });
      try {
        await check(base, Promise.race([import('./perfTrace'), deadline]));
      } finally {
        clearTimeout(timer);
      }
    } finally {
      await browser.close();
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

const guide = `<section class="rs-page"><div class="mpage"></div></section>
<script>window.__perf = {lastLong: 0, long: [], liveBlobs: new Set(), gallery: Promise.resolve()};</script>`;

it.each([404, 503])(
  'traces a frame-denied child document returning HTTP %i in Chromium',
  async (status) => {
    await browserTrace(
      (req, res) => {
        if (req.url === '/dos.html') {
          res.setHeader('Content-Type', 'text/html');
          res.end(guide + '<iframe src="/child"></iframe>');
          return;
        }
        res.writeHead(status, { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY', 'X-Padding': 'x'.repeat(2048) });
        res.end('Missing frame');
      },
      async (base, run) => {
        if (status === 503) {
          await expect(run).rejects.toThrow(`${base}/child (HTTP 503`);
          expect(writeFileSync).not.toHaveBeenCalled();
        } else {
          await expect(run).rejects.toThrow('Trace exited successfully');
          expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({ requests: 2, kb: 3 });
        }
      },
    );
  },
  15_000,
);

it.each(['ok', 'compressed', 'missing import', 'missing fetch', 'blob 503', 'blob 200'])(
  'traces a dedicated worker in Chromium (%s)',
  async (fixture) => {
    const body = 'x'.repeat(8192);
    await browserTrace(
      (req, res) => {
        switch (req.url) {
          case '/dos.html': {
            const script = fixture.startsWith('blob')
              ? `URL.createObjectURL(new Blob(['fetch("http://127.0.0.1:${req.socket.localPort}/asset").then(r => r.arrayBuffer()).then(b => postMessage(b.byteLength))']))`
              : '"/worker.js"';
            res.setHeader('Content-Type', 'text/html');
            res.end(guide + `<script>__perf.gallery = new Promise(done => { const w = new Worker(${script}); w.onmessage = done; });</script>`);
            break;
          }
          case '/worker.js': {
            const script =
              '/*' + 'w'.repeat(4096) + '*/importScripts("/import.js"); fetch("/asset").then(r => r.arrayBuffer()).then(b => postMessage(b.byteLength))';
            res.setHeader('Content-Type', 'text/javascript');
            if (fixture === 'compressed') {
              res.setHeader('Content-Encoding', 'gzip');
              // About 2 KiB on the wire and 7 KiB decoded. Streaming omits Content-Length.
              const padding = Array.from({ length: 800 }, (_, i) => i.toString(16)).join('-');
              res.write(gzipSync(`/*${padding}*/${script}`));
              res.end();
            } else res.end(script);
            break;
          }
          case '/import.js':
            res.writeHead(fixture === 'missing import' ? 404 : 200, { 'Content-Type': 'text/javascript' });
            res.end('/* imported */');
            break;
          default:
            res.statusCode = fixture === 'blob 503' ? 503 : fixture === 'missing fetch' ? 404 : 200;
            res.end(body);
        }
      },
      async (base, run) => {
        if (fixture === 'ok' || fixture === 'compressed') {
          await expect(run).rejects.toThrow('Trace exited successfully');
          const row = JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0];
          expect(row.requests).toBe(4);
          expect(row.jsKb).toBe(fixture === 'compressed' ? 2 : 4);
          expect(row.kb).toBeGreaterThanOrEqual(row.jsKb + 8);
        } else if (fixture === 'blob 200') {
          await expect(run).rejects.toThrow('Trace exited successfully');
          const row = JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0];
          expect(row.biggest).toBe('asset 8 KB');
        } else {
          const path = fixture === 'missing import' ? 'import.js' : 'asset';
          const status = fixture === 'blob 503' ? 503 : 404;
          await expect(run).rejects.toThrow(`${base}/${path} (HTTP ${status}`);
          expect(writeFileSync).not.toHaveBeenCalled();
        }
      },
    );
  },
  15_000,
);

function workerBodies(paddingLength: number, prefixes: number[]) {
  const padding = Array.from({ length: paddingLength }, (_, i) => i.toString(16)).join('-');
  return prefixes.map((prefix) => gzipSync(`/*${padding.slice(0, prefix).padEnd(padding.length, 'x')}*/postMessage(1)`));
}
const startWorker = `const work = () => new Promise((done, fail) => {
  const w = new Worker('/worker.js'); w.onmessage = done; w.onerror = fail;
});`;

function sendWorker(res: ServerResponse, body: Buffer, headerPadding: number, knownLength = false) {
  if (headerPadding) res.setHeader('X-Padding', 'x'.repeat(headerPadding));
  if (knownLength) res.setHeader('Content-Length', body.length);
  res.writeHead(200, { 'Content-Type': 'text/javascript', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-store' });
  res.write(body);
  res.end();
}

it('matches a known worker size before resolving streamed sizes (Q701)', async () => {
  const bodies = workerBodies(6000, [0, 25_631, 9000]);
  expect(bodies.map((body) => body.length)).toEqual([82, 12_933, 4564]);
  let served = 0;
  await browserTrace(
    (req, res) => {
      if (req.url === '/worker.js') {
        const i = served++;
        sendWorker(res, bodies[i], i === 0 ? 16_000 : 0, i === 1);
      } else {
        res.setHeader('Content-Type', 'text/html');
        res.end(guide + `<script>${startWorker} __perf.gallery = (async () => { await work(); await work(); await work(); })();</script>`);
      }
    },
    async (_base, run) => {
      await expect(run).rejects.toThrow('Trace exited successfully');
      expect(served).toBe(3);
      expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({
        jsFiles: 3,
        jsKb: 33,
        biggest: 'worker.js 16 KB',
      });
    },
  );
}, 15_000);

it('counts both compressed sizes when two workers load equally long scripts from the same URL (Q697)', async () => {
  const bodies = workerBodies(1800, [0, Infinity]);
  let served = 0;
  await browserTrace(
    (req, res) => {
      if (req.url === '/worker.js') {
        // Put the largest headers on the smallest body so swapping the bodies changes "biggest".
        const i = served++;
        sendWorker(res, bodies[i], i === 0 ? 4096 : 0);
      } else {
        res.setHeader('Content-Type', 'text/html');
        res.end(
          guide +
            `<script>__perf.gallery = (async () => {
          for (let i = 0; i < 2; i++) await new Promise(done => { new Worker('/worker.js').onmessage = done; });
        })();</script>`,
        );
      }
    },
    async (_base, run) => {
      await expect(run).rejects.toThrow('Trace exited successfully');
      expect(served).toBe(2);
      expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({ requests: 3, jsFiles: 2, jsKb: 8, biggest: 'worker.js 4 KB' });
    },
  );
}, 15_000);

it.each(['navigate', 'clear'])(
  'retains the original worker body sizes when the creator timings change (%s, Q698)',
  async (mode) => {
    const bodies = workerBodies(6000, [25_631, 9000, 0, 2000]);
    expect(bodies.map((b) => b.length)).toEqual([12_933, 4564, 82, 1077]);
    let served = 0;
    await browserTrace(
      (req, res) => {
        if (req.url === '/worker.js') {
          const i = served++;
          sendWorker(res, bodies[i], i === 0 ? 16_000 : 0, i >= 2);
          return;
        }
        res.setHeader('Content-Type', 'text/html');
        if (req.url?.startsWith('/frame')) {
          res.end(`<script>${startWorker} (async () => { await work(); await work(); parent.postMessage('done', location.origin); })();</script>`);
          return;
        }
        const script =
          mode === 'clear'
            ? `${startWorker} await work(); await work(); performance.clearResourceTimings(); await work(); await work();`
            : `const frame = document.createElement('iframe'); document.body.append(frame);
             for (const src of ['/frameA', '/frameB']) {
               await new Promise(done => { addEventListener('message', done, { once: true }); frame.src = src; });
             }`;
        res.end(guide + `<script>__perf.gallery = (async () => { ${script} })();</script>`);
      },
      async (_base, run) => {
        await expect(run).rejects.toThrow('Trace exited successfully');
        expect(served).toBe(4);
        expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({
          jsFiles: 4,
          jsKb: 35,
          kb: mode === 'navigate' ? 36 : 35,
          biggest: 'worker.js 28 KB',
        });
      },
    );
  },
  15_000,
);

it.each(['headers', 'redirect'])(
  'rejects ambiguous overlapping worker sizes with delayed %s (Q699)',
  async (mode) => {
    const bodies = workerBodies(6000, [0, 25_631, 9000]);
    let served = 0;
    await browserTrace(
      (req, res) => {
        if (req.url === '/dos.html') {
          res.setHeader('Content-Type', 'text/html');
          res.end(
            guide +
              `<script>${startWorker}
            __perf.gallery = Promise.all([0, 45, 90].map(ms => new Promise(done => setTimeout(done, ms)).then(work)));</script>`,
          );
          return;
        }
        if (req.url === '/worker.js') {
          const i = served++;
          if (mode === 'redirect') {
            setTimeout(() => {
              res.writeHead(302, { Location: `/final-${i}.js`, 'Cache-Control': 'no-store' });
              res.end();
            }, [350, 150, 0][i]);
          } else setTimeout(() => sendWorker(res, bodies[i], i === 0 ? 16_000 : 0), [400, 180, 0][i]);
          return;
        }
        const i = Number(req.url?.match(/^\/final-(\d)\.js$/)?.[1]);
        if (Number.isInteger(i)) sendWorker(res, bodies[i], i === 0 ? 16_000 : 0);
        else res.writeHead(404).end();
      },
      async (base, run) => {
        await expect(run).rejects.toThrow(`missing or ambiguous encoded worker-script size for ${base}/worker.js`);
        expect(served).toBe(3);
        expect(writeFileSync).not.toHaveBeenCalled();
      },
    );
  },
  15_000,
);

it('counts three overlapping same-URL workers completing out of creation order (Q702)', async () => {
  const bodies = workerBodies(6000, [0, 25_631, 9000]);
  let served = 0;
  const completed: number[] = [];
  await browserTrace(
    (req, res) => {
      if (req.url === '/worker.js') {
        const i = served++;
        setTimeout(() => {
          completed.push(i);
          sendWorker(res, bodies[i], i === 0 ? 16_000 : 0, i !== 0);
        }, [400, 180, 0][i]);
      } else {
        res.setHeader('Content-Type', 'text/html');
        res.end(
          guide + `<script>${startWorker} __perf.gallery = Promise.all([0, 45, 90].map(ms => new Promise(done => setTimeout(done, ms)).then(work)));</script>`,
        );
      }
    },
    async (_base, run) => {
      await expect(run).rejects.toThrow('Trace exited successfully');
      expect(served).toBe(3);
      expect(completed).toEqual([2, 1, 0]);
      expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({
        requests: 4,
        jsFiles: 3,
        jsKb: 33,
        biggest: 'worker.js 16 KB',
      });
    },
  );
}, 15_000);

it('retains two worker sizes after clearing timings and loading a third worker (Q702)', async () => {
  const bodies = workerBodies(6000, [25_631, 9000, 0]);
  let served = 0;
  await browserTrace(
    (req, res) => {
      if (req.url === '/worker.js') {
        const i = served++;
        sendWorker(res, bodies[i], i === 0 ? 16_000 : 0, i === 2);
      } else {
        res.setHeader('Content-Type', 'text/html');
        res.end(
          guide +
            `<script>${startWorker} __perf.gallery = (async () => {
          await work(); await work(); performance.clearResourceTimings(); await work();
        })();</script>`,
        );
      }
    },
    async (_base, run) => {
      await expect(run).rejects.toThrow('Trace exited successfully');
      expect(served).toBe(3);
      expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({
        requests: 4,
        jsFiles: 3,
        jsKb: 33,
        biggest: 'worker.js 28 KB',
      });
    },
  );
}, 15_000);

it('counts a redirected fetch alongside a compressed dedicated worker (Q702)', async () => {
  const body = workerBodies(6000, [9000])[0];
  let workers = 0;
  await browserTrace(
    (req, res) => {
      if (req.url === '/worker.js') {
        workers++;
        sendWorker(res, body, 0);
      } else if (req.url === '/redirect') {
        res.writeHead(302, { Location: '/asset', 'X-Padding': 'x'.repeat(4096) });
        res.end();
      } else if (req.url === '/asset') {
        res.end('x'.repeat(8192));
      } else {
        res.setHeader('Content-Type', 'text/html');
        res.end(guide + `<script>${startWorker} __perf.gallery = Promise.all([work(), fetch('/redirect').then(r => r.text())]);</script>`);
      }
    },
    async (_base, run) => {
      await expect(run).rejects.toThrow('Trace exited successfully');
      expect(workers).toBe(1);
      expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).rows[0]).toMatchObject({
        requests: 4,
        jsFiles: 1,
        jsKb: 5,
        biggest: 'asset 8 KB',
      });
    },
  );
}, 15_000);

it.each(['early', 'late', 'no redirect extra info'])('associates the blocked status with the final redirect hop (%s)', async (order) => {
  selectedPage.value = 'dos.html';
  vi.useFakeTimers();
  const extra = (statusCode: number) => cdp.emit('Network.responseReceivedExtraInfo', { requestId: 'script', statusCode });
  pageGoto.mockImplementationOnce(() => {
    request('script', 'http://localhost/redirect', 'Script');
    if (order === 'early') extra(302);
    cdp.emit('Network.requestWillBeSent', {
      requestId: 'script',
      request: { url: 'http://localhost/final.js' },
      type: 'Script',
      redirectResponse: { status: 302, encodedDataLength: 100 },
      redirectHasExtraInfo: order !== 'no redirect extra info',
    });
    cdp.emit('Network.loadingFailed', { requestId: 'script', errorText: 'net::ERR_BLOCKED_BY_ORB' });
    setTimeout(() => {
      if (order === 'late') extra(302);
      extra(404);
    }, 10);
    return new Promise(() => {});
  });
  const run = import('./perfTrace').catch((err: unknown) => err);
  await vi.waitFor(() => expect(pageGoto).toHaveBeenCalled(), { interval: 1 });
  await vi.advanceTimersByTimeAsync(10);
  await vi.waitFor(async () => expect(await Promise.race([run, Promise.resolve(undefined)])).toBeInstanceOf(Error), { interval: 1 });
  expect(await run).toEqual(new Error('dos.html: failed HTTP transfers: http://localhost/final.js (HTTP 404, net::ERR_BLOCKED_BY_ORB)'));
  expect(writeFileSync).not.toHaveBeenCalled();
});

it('reports the HTTP status and the ORB error for a blocked classic script from another host', async () => {
  await browserTrace(
    (req, res) => {
      if (req.url === '/dos.html') {
        res.setHeader('Content-Type', 'text/html');
        res.end(guide + `<script src="http://localhost:${req.socket.localPort}/missing.js"></script>`);
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff' });
        res.end('{"missing":true}');
      }
    },
    async (base, run) => {
      await expect(run).rejects.toThrow(`${base.replace('127.0.0.1', 'localhost')}/missing.js (HTTP 404, net::ERR_BLOCKED_BY_ORB)`);
      expect(writeFileSync).not.toHaveBeenCalled();
    },
  );
});
