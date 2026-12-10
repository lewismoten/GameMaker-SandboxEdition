// Exercise the trace CLI's cold transfer sampling boundary with CDP network events.
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { idleWork, pageEvaluate, writeFileSync, selectedPage, guideReady } = vi.hoisted(() => ({
  idleWork: vi.fn(),
  selectedPage: { value: 'home' },
  guideReady: vi.fn(),
  pageEvaluate: vi.fn(() => ({ long: [], cls: 0 })),
  writeFileSync: vi.fn(),
}));
const cdp = Object.assign(new EventEmitter(), { send: async () => ({ metrics: [] }) });
vi.mock('node:fs', () => ({ mkdirSync: vi.fn(), writeFileSync }));
vi.mock('./perfLib', () => ({
  arg: (name: string) => (name === 'only' ? selectedPage.value : undefined),
  applySlowdown: vi.fn(),
  perfConditions: () => ({ throttle: 4, network: '4g' }),
  OBSERVE: '',
  target: () => ({ base: 'http://localhost', stop: vi.fn() }),
  launch: () => ({
    close: vi.fn(),
    newContext: () => ({
      close: vi.fn(),
      newCDPSession: () => cdp,
      newPage: () => ({
        addInitScript: vi.fn(),
        goto: vi.fn(),
        locator: () => ({ first: () => ({ waitFor: guideReady }) }),
        waitForLoadState: vi.fn().mockRejectedValue(new Error('Network idle timed out')),
        waitForTimeout: idleWork,
        evaluate: pageEvaluate,
      }),
    }),
  }),
}));

function request(id: string, url: string) {
  cdp.emit('Network.requestWillBeSent', { requestId: id, request: { url } });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  selectedPage.value = 'home';
  cdp.removeAllListeners();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('Trace exited successfully');
  });
});

afterEach(() => vi.restoreAllMocks());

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
