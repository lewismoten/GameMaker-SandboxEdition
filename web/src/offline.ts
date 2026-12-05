// Registers the site's service worker (production builds only; see siteWorker.ts).
// It installs only the app shell; once it is running, this hands it the files the page
// already loaded (the chunks for the interface shown, the games looked at) so they work
// offline too. Later downloads pass through the worker and are cached as they happen.
//
// A new version of the site waits until the visitor says so: a small notice offers to
// reload (a game on the desk's PC, or one being played, is never switched off by itself).

import { reloadForNewest, watchLoadFailures } from './offline/loadFailure';
import { inArchiveReplay, REPLAY_MISSING } from './offline/replay';
import { fadeOutLater, isPlayPage, setPendingUpdate } from './offline/updateState';
import { registerSiteWorker } from './offline/workerStatus';

const HOUR = 60 * 60 * 1000;

export function registerServiceWorker(): void {
  // a Wayback replay: no worker, no update or offline notices, and a calm note for a part that was not saved
  if (inArchiveReplay()) return watchLoadFailures(() => showNotice(REPLAY_MISSING, true));
  watchLoadFailures(showNotice);
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener('message', (event: MessageEvent) => {
    if (event.data?.type === 'offline-missing') showNotice('Not in your offline copy. Connect and choose Play offline to add this content.', true);
  });
  // there was a worker before this one: a newer one taking over is a new version
  let hadController = !!sw.controller;
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    if (!sw.controller || reloading) return;
    const firstControl = !hadController;
    hadController = true;
    if (firstControl && !asked) return;
    // updated from this page, or from another tab of the site: then this page asks too
    if (!asked) return offerUpdate(undefined);
    reloading = true;
    location.reload();
  });
  startOfflineWorker();
}

let workerAttempt = 0;
let currentRegistration: ServiceWorkerRegistration | undefined;
let updateTimer: number | undefined;
let registrationListeners: AbortController | undefined;
const cachedWorkers = new WeakSet<ServiceWorker>();

/** Also used by Play offline to retry a failed registration without reloading the page. */
export function startOfflineWorker(): void {
  if (!import.meta.env.PROD || inArchiveReplay()) return;
  const sw = navigator.serviceWorker;
  const attempt = ++workerAttempt;
  registerSiteWorker()
    .then((reg) => {
      if (attempt !== workerAttempt || reg === currentRegistration) return;
      registrationListeners?.abort();
      registrationListeners = new AbortController();
      const { signal } = registrationListeners;
      currentRegistration = reg;
      if (updateTimer !== undefined) window.clearInterval(updateTimer);
      // A page left open for hours still hears of a new version, from its current registration.
      updateTimer = window.setInterval(() => void reg.update().catch(() => undefined), HOUR);
      const offer = (worker: ServiceWorker | null) => worker && (sw.controller || reg.active) && offerUpdate(worker);
      const watched = new WeakSet<ServiceWorker>();
      const watch = (worker: ServiceWorker | null) => {
        if (!worker || watched.has(worker)) return;
        watched.add(worker);
        const changed = () => {
          if (worker.state === 'installed') offer(worker);
          if (worker.state !== 'activated' || reg.active !== worker || cachedWorkers.has(worker)) return;
          cachedWorkers.add(worker);
          const urls = performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .filter((u) => u.startsWith(location.origin));
          worker.postMessage({ cacheUrls: [...new Set(urls)] });
        };
        worker.addEventListener('statechange', changed, { signal });
        changed();
      };
      reg.addEventListener('updatefound', () => watch(reg.installing), { signal });
      watch(reg.active);
      watch(reg.waiting);
      watch(reg.installing);
    })
    .catch((error: unknown) => console.warn('Could not start the offline worker:', error));
}

let asked = false;
/** The new version waiting for a Reload, if one is. */
let waiting: ServiceWorker | undefined;
let notice: HTMLElement | undefined;

/** Activate a waiting update and reload only after the visitor requests it. */
export function requestReload(worker: ServiceWorker | undefined): void {
  asked = true;
  if (worker && navigator.serviceWorker.controller === worker) location.reload();
  else reloadForNewest(worker, () => location.reload());
}

/** Resolve the current waiting worker, unless the visitor cancels or the lookup takes too long. */
export async function requestOfflineReload(signal: AbortSignal): Promise<boolean> {
  const base = new URL('./', location.href).href;
  const script = new URL('sw.js', base).href;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel!: () => void;
  const cancelled = new Promise<false>((resolve) => {
    cancel = () => resolve(false);
    signal.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => resolve(false), 10000);
  });
  try {
    if (signal.aborted) return false;
    const lookup = navigator.serviceWorker.getRegistration(location.href).then(
      (reg) => ({ reg }),
      () => ({ reg: undefined }),
    );
    const result = await Promise.race([lookup, cancelled]);
    if (result === false || signal.aborted) return false;
    const reg = result.reg;
    const worker = reg?.scope === base && reg.waiting?.scriptURL === script ? reg.waiting : undefined;
    requestReload(worker);
    return true;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

/**
 * "A new version is ready": Reload now, or Later (it is used the next time the site opens).
 * Without a worker, another tab has already switched to it: Reload just reloads. Exported so a headless
 * check can show the notice (scripts: import("/src/offline.ts") in a dev page, then offerUpdate(undefined)).
 */
export function offerUpdate(worker: ServiceWorker | undefined): void {
  waiting = worker;
  const doReload = () => requestReload(worker);
  // Settings keeps "New version ready" whatever happens to the notice
  setPendingUpdate(doReload);
  // a game playing here is never covered: the next page that is not a play page shows the notice
  if (isPlayPage(location.pathname)) return;
  if (notice?.isConnected) notice.remove();
  const button = (label: string, primary: boolean, onclick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = `font:inherit;padding:4px 12px;border-radius:4px;cursor:pointer;border:1px solid #fff;${primary ? 'background:#fff;color:#000080;font-weight:bold' : 'background:transparent;color:#fff'}`;
    b.addEventListener('click', onclick);
    return b;
  };
  const text = document.createElement('span');
  text.textContent = 'A new version of Game-Maker is ready.';
  notice = document.createElement('div');
  notice.className = 'gm-update';
  notice.setAttribute('role', 'status');
  notice.style.cssText =
    'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;' +
    'max-width:calc(100vw - 32px);box-sizing:border-box;padding:10px 14px;border-radius:6px;background:#000080;color:#fff;' +
    'font:14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.45)';
  notice.append(
    text,
    button('Reload', true, () => {
      text.textContent = 'Updating…';
      cancelFade();
      doReload();
    }),
    button('Later', false, () => notice?.remove()),
  );
  const cancelFade = fadeOutLater(notice);
  // first in the page, so a keyboard user's first Tab reaches it (it is fixed at the bottom, so
  // the order on screen is unchanged); at the end of the body it took every control to get there
  document.body.prepend(notice);
}

/** A short status notice (dismissible), for a part of the site that would not load. */
function showNotice(message: string, calm = false): void {
  const canReload = navigator.onLine !== false && !calm;
  const host = [...document.querySelectorAll(':modal')].at(-1) ?? document.body;
  if (notice?.parentElement === host && notice.dataset.message === message && notice.dataset.reload === String(canReload)) return;
  if (notice?.isConnected) notice.remove();
  const text = document.createElement('span');
  text.setAttribute('role', 'status');
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'OK';
  close.style.cssText = 'font:inherit;padding:4px 12px;border-radius:4px;cursor:pointer;border:1px solid #fff;background:transparent;color:#fff';
  close.addEventListener('click', () => notice?.remove());
  // online, a part that would not load is usually one a deploy replaced: Reload brings the newest
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'Reload';
  reload.style.cssText = 'font:inherit;padding:4px 12px;border-radius:4px;cursor:pointer;border:1px solid #fff;background:#fff;color:#000080;font-weight:bold';
  reload.addEventListener('click', () => {
    text.textContent = 'Reloading…';
    requestReload(waiting);
  });
  notice = document.createElement('div');
  notice.className = 'gm-update';
  notice.dataset.message = message;
  notice.dataset.reload = String(canReload);
  notice.style.cssText =
    'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;' +
    'max-width:calc(100vw - 32px);box-sizing:border-box;padding:10px 14px;border-radius:6px;background:#000080;color:#fff;' +
    'font:14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.45)';
  notice.append(text, ...(canReload ? [reload] : []), close);
  // first in the page, so a keyboard user's first Tab reaches it (it is fixed at the bottom, so
  // the order on screen is unchanged); at the end of the body it took every control to get there
  host.prepend(notice);
  text.textContent = message;
}
