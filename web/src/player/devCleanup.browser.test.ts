// Dev instrumentation must let go of a stopped player and leave other players alone.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../test/editorBrowser';

it.each([false, true])(
  'releases dev hooks and __gm after Stop (logging enabled = %s)',
  async (enabled) => {
    const fixture = await editorBrowser(6120);
    try {
      await fixture.page.evaluate(`(async () => {
      const { mountPlayer } = await import('/src/player/player.ts');
      const { testGame } = await import('/src/editor/check/testGame.ts');
      const { GameFiles } = await import('/src/project/files.ts');
      const { startInteractionLog, onDevLogFlush } = await import('/src/devLog/interactionLog.ts');
      localStorage.setItem('gm-dev-log', '${enabled ? '1' : '0'}');
      const batches = [];
      const fetch = window.fetch.bind(window);
      window.fetch = (url, options) => {
        if (url === '/__gm-devlog') {
          batches.push(...JSON.parse(options.body));
          return Promise.resolve(new Response());
        }
        return fetch(url, options);
      };
      Object.defineProperty(navigator, 'sendBeacon', { value: undefined, configurable: true });
      startInteractionLog();
      const { files } = testGame(['##########', '#S......E#', '##########']);
      const mount = () => {
        const host = document.createElement('main');
        document.body.append(host);
        return mountPlayer(host, new GameFiles(files), 'test.gam', { autoStart: true, record: true, skipTitle: true });
      };
      window.fixture = { mount, player: mount(), batches, onDevLogFlush };
    })()`);
      await fixture.page.waitForFunction('!!window.__gm');
      // Wait for the dynamic game-log import before checking its removal.
      await fixture.page.evaluate("import('/src/devLog/gameLog.ts')");
      const result = await fixture.page.evaluate(`(async () => {
      const { player, batches, onDevLogFlush } = window.fixture;
      const session = window.__gm.session;
      session.rec.doRecord(77);
      player.stop();
      await player.done;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const released = !('__gm' in window);
      window.dispatchEvent(new Event('pagehide'));
      const finalInputs = batches.filter(e => e.kind === 'game-input').length;
      batches.length = 0;
      if (!${enabled}) document.querySelector('.dev-log-toggle').click();
      // If the stopped session still has a flush callback, this input would be sent.
      session.rec.initRecord();
      session.rec.doRecord(75);
      let calls = 0;
      const off = onDevLogFlush(() => calls++);
      window.dispatchEvent(new Event('pagehide'));
      off();
      off();
      window.dispatchEvent(new Event('pagehide'));
      return { released, finalInputs, staleInputs: batches.filter(e => e.kind === 'game-input').length, calls };
    })()`);
      expect(result).toEqual({ released: true, finalInputs: enabled ? 1 : 0, staleInputs: 0, calls: 1 });

      await fixture.page.evaluate('window.fixture.first = window.fixture.mount()');
      await fixture.page.waitForFunction('window.__gm?.session.m === window.fixture.first.machine');
      await fixture.page.evaluate('window.fixture.second = window.fixture.mount()');
      await fixture.page.waitForFunction('window.__gm?.session.m === window.fixture.second.machine');
      expect(
        await fixture.page.evaluate(`(async () => {
      const { first, second } = window.fixture;
      first.stop();
      await first.done;
      const preserved = window.__gm?.session.m === second.machine;
      second.stop();
      await second.done;
      await new Promise(requestAnimationFrame);
      return { preserved, released: !('__gm' in window) };
    })()`),
      ).toEqual({ preserved: true, released: true });
    } finally {
      await fixture.close();
    }
  },
  30_000,
);

it('does not attach a dev log when its import resolves after Stop', async () => {
  const fixture = await editorBrowser(6120);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  try {
    await fixture.page.route('**/src/devLog/gameLog.ts*', async (route) => {
      await gate;
      await route.continue();
    });
    await fixture.page.evaluate(`(async () => {
      const { mountPlayer } = await import('/src/player/player.ts');
      const { testGame } = await import('/src/editor/check/testGame.ts');
      const { GameFiles } = await import('/src/project/files.ts');
      const { files } = testGame(['##########', '#S......E#', '##########']);
      const state = window.fixture = {};
      state.player = mountPlayer(document.querySelector('main'), new GameFiles(files), 'test.gam', {
        autoStart: true, record: true, skipTitle: true,
        onSession: s => { state.session = s; state.initRecord = s.rec.initRecord; },
      });
    })()`);
    await fixture.page.waitForFunction('!!window.fixture.session');
    await fixture.page.evaluate('window.fixture.player.stop(); window.fixture.player.done');
    release();
    await fixture.page.evaluate("import('/src/devLog/gameLog.ts')");
    expect(
      await fixture.page.evaluate(`(async () => {
      await new Promise(requestAnimationFrame);
      const { session, initRecord } = window.fixture;
      return { untouched: session.rec.initRecord === initRecord, released: !('__gm' in window) };
    })()`),
    ).toEqual({ untouched: true, released: true });
  } finally {
    release();
    await fixture.close();
  }
}, 30_000);

it('does not publish __gm when a frame observer stops the player', async () => {
  const fixture = await editorBrowser(6120);
  try {
    const result = await fixture.page.evaluate(`(async () => {
      const { mountPlayer } = await import('/src/player/player.ts');
      const { testGame } = await import('/src/editor/check/testGame.ts');
      const { GameFiles } = await import('/src/project/files.ts');
      const { files } = testGame(['##########', '#S......E#', '##########']);
      let frames = 0;
      const player = mountPlayer(document.querySelector('main'), new GameFiles(files), 'test.gam', {
        autoStart: true, record: true, skipTitle: true,
        onFrame: () => { frames++; player.stop(); },
      });
      await player.done;
      await new Promise(requestAnimationFrame);
      return { frames, released: !('__gm' in window) };
    })()`);
    expect(result).toEqual({ frames: 1, released: true });
  } finally {
    await fixture.close();
  }
}, 30_000);
