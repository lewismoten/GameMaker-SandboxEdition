// A saved copy can serve a navigation only through the active worker for this site.
let pending: Promise<ServiceWorkerRegistration> | undefined;

export function registerSiteWorker(): Promise<ServiceWorkerRegistration> {
  const attempt = navigator.serviceWorker.register('./sw.js');
  pending = attempt;
  const settled = () => {
    if (pending === attempt) pending = undefined;
  };
  void attempt.then(settled, settled);
  return attempt;
}

const unavailable = 'Offline play could not start. Retry while connected.';

interface OfflineWorkerStatus {
  workerProblem?: string;
  waitingWorker?: ServiceWorker;
}

/** Check the registration matching this page, including a first install still in flight. */
export function offlineWorkerStatus(): Promise<OfflineWorkerStatus> {
  const base = new URL('./', location.href).href;
  const script = new URL('sw.js', base).href;
  const sw = navigator.serviceWorker;
  return new Promise((resolve) => {
    const listeners = new AbortController();
    const finish = (workerProblem?: string, waitingWorker?: ServiceWorker) => {
      clearTimeout(timer);
      listeners.abort();
      resolve({ workerProblem, waitingWorker });
    };
    const timer = setTimeout(() => finish('The offline worker is still starting. Try again in a moment.'), 10000);
    const active = (reg?: ServiceWorkerRegistration) => reg?.scope === base && reg.active?.scriptURL === script && reg.active.state === 'activated';
    const check = async () => {
      const registering = pending;
      let reg = await sw.getRegistration(location.href);
      if (active(reg)) return finish();
      if (registering) {
        // A new register() may still be fetching sw.js and have no visible registration yet.
        await registering;
        reg = await sw.getRegistration(location.href);
      }
      if (listeners.signal.aborted) return;
      if (active(reg)) return finish();
      if (reg?.scope !== base) return finish(unavailable);
      const worker = [reg.active, reg.waiting, reg.installing].find((w) => w?.scriptURL === script);
      if (!worker) return finish(unavailable);
      const changed = () => {
        if (active(reg)) finish();
        // Replacement installs deliberately wait for the visitor's Reload; waiting longer
        // or registering again cannot activate them and must not interrupt a running game.
        else if (reg?.active && worker.state === 'installed' && reg.waiting === worker)
          finish('The offline worker is ready. Reload to start offline play. This ends any game running on this page.', worker);
        else if (worker.state === 'redundant') finish(unavailable);
      };
      worker.addEventListener('statechange', changed, { signal: listeners.signal });
      changed();
    };
    void check().catch(() => finish(unavailable));
  });
}
