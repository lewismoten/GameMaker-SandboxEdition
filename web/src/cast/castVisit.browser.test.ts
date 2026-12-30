// A Cast visit releases its stage and shared content when the desk takes over.
import { expect, it } from 'vitest';
import { editorBrowser } from '../../test/editorBrowser';

it('releases the stage listener, observer, frame and sound on abort', async () => {
  const fixture = await editorBrowser();
  try {
    const result = await fixture.page.evaluate(`(async () => {
      const { castStage } = await import('/src/cast/castStage.ts');
      const { StageSound } = await import('/src/cast/castSound.ts');
      let disposed = 0;
      const dispose = StageSound.prototype.dispose;
      StageSound.prototype.dispose = function () { disposed++; return dispose.call(this); };
      let disconnected = 0;
      const Observer = window.IntersectionObserver;
      window.IntersectionObserver = class extends Observer {
        disconnect() { disconnected++; super.disconnect(); }
      };
      const pending = new Set();
      let next = 0;
      window.requestAnimationFrame = () => { const id = ++next; pending.add(id); return id; };
      window.cancelAnimationFrame = (id) => pending.delete(id);
      const listeners = new Set();
      let visibilityCalls = 0;
      const add = document.addEventListener.bind(document);
      document.addEventListener = (type, listener, options) => {
        if (type === 'visibilitychange') {
          const original = listener;
          listener = (event) => { visibilityCalls++; original.call(document, event); };
          listeners.add(listener);
          options?.signal?.addEventListener('abort', () => listeners.delete(listener), { once: true });
        }
        add(type, listener, options);
      };
      const life = new AbortController();
      castStage([], { get: () => undefined, set: () => {} }, life.signal);
      document.dispatchEvent(new Event('visibilitychange'));
      const before = { listeners: listeners.size, frames: pending.size };
      life.abort();
      document.dispatchEvent(new Event('visibilitychange'));
      return { before, listeners: listeners.size, visibilityCalls, frames: pending.size, disconnected, disposed };
    })()`);
    expect(result).toEqual({ before: { listeners: 1, frames: 1 }, listeners: 0, visibilityCalls: 1, frames: 0, disconnected: 1, disposed: 1 });
  } finally {
    await fixture.close();
  }
}, 30_000);

it('ends the Cast visit and clears its content when switching to the desk', async () => {
  const fixture = await editorBrowser();
  try {
    await fixture.page.evaluate(`(async () => {
      document.querySelector('#host').id = 'app';
      history.replaceState(null, '', '#/cast');
      await import('/src/main.ts');
    })()`);
    await fixture.page.locator('.cast-stage').waitFor({ timeout: 15000 });
    const result = await fixture.page.evaluate(`(async () => {
      const content = document.querySelector('#content');
      let signal;
      const add = document.addEventListener.bind(document);
      // The stage is already mounted; capture its visit from a second Cast route.
      document.addEventListener = (type, listener, options) => {
        if (type === 'visibilitychange' && options?.signal) signal = options.signal;
        add(type, listener, options);
      };
      location.hash = '#/cast?visit=second';
      await new Promise((resolve, reject) => {
        const deadline = setTimeout(() => reject(new Error('Cast visit did not start')), 10000);
        const poll = () => signal ? (clearTimeout(deadline), resolve()) : setTimeout(poll, 10);
        poll();
      });
      const hadContent = content.childNodes.length > 0;
      location.hash = '#/desk';
      await new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
      return { hadContent, aborted: signal.aborted, children: content.childNodes.length };
    })()`);
    expect(result).toEqual({ hadContent: true, aborted: true, children: 0 });
  } finally {
    await fixture.close();
  }
}, 30_000);
