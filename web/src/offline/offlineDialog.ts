// Today's web: choose offline tiers, download or resume, and remove a prepared copy.
import './offline.css';
import { requestOfflineReload, startOfflineWorker } from '../offline';
import { inArchiveReplay } from './replay';
import { h, clear, modal } from '../editor/core/ui';
import { progressAnnouncements } from '../editor/core/progressAnnouncements';
import { hasRoom, makeOffline, offlineStatus, removeOffline, sizeText, type OfflineStatus } from './offlineCopy';
import { offlineTiers, type OfflineTier } from './tiers';

const readyMessage = '✓ Ready offline. Your selected tiers are kept in this browser.';
const removedMessage = 'Removed the prepared copy.';
type RemovalResult = { ok: true } | { ok: false; error: unknown };
// Removal survives dismissal; a reopened dialog must observe the same operation.
let pendingRemoval: Promise<RemovalResult> | undefined;

export async function openOfflineDialog(): Promise<void> {
  if (inArchiveReplay()) return;
  let stop = new AbortController();
  let generation = 0;
  let reloadStop: AbortController | undefined;
  await modal<void>('Play offline', (close) => {
    const body = h('div', { class: 'offline-copy' });
    const status = h('p', { role: 'status', 'aria-live': 'polite' }, 'Checking what is here already…');
    const content = h('div');
    body.append(status, content);
    const closeButton = () => h('button', { type: 'button', onclick: () => close(undefined) }, 'Close');
    const replaceContent = (...children: HTMLElement[]) => {
      // Controls are transient; keep keyboard focus on the modal's persistent Close.
      if (content.contains(document.activeElement)) body.closest('dialog')?.querySelector<HTMLButtonElement>('.modal-close')?.focus();
      clear(content, ...children);
    };
    const show = (s: OfflineStatus, note = '', checking = false) => {
      status.className = '';
      if (!s.supported) {
        status.textContent = note || (s.reason ?? 'An offline copy cannot be made here.');
        replaceContent(closeButton());
        return;
      }
      const message =
        note ||
        s.workerProblem ||
        (s.ready
          ? readyMessage
          : s.copy === 'outdated'
            ? 'An update is available. The previous complete copy stays until this selection is ready.'
            : 'Choose what to keep. Verified files are reused when you update or resume.');
      if (status.textContent !== message) status.textContent = message;
      const choices = h('fieldset', { class: 'offline-tiers' });
      choices.append(h('legend', null, 'Keep in this browser'));
      for (const [tier, label] of Object.entries(offlineTiers) as [OfflineTier, string][]) {
        const input = h('input', { type: 'checkbox', checked: s.tiers.includes(tier), disabled: checking || tier === 'core' });
        input.addEventListener('change', () => {
          const tiers = input.checked ? [...s.tiers, tier] : s.tiers.filter((t) => t !== tier);
          check(tiers, s);
        });
        const bytes = s.tierFiles.filter((f) => f.tier === tier).reduce((n, f) => n + f.stored, 0);
        choices.append(h('label', null, input, ` ${label} (${sizeText(bytes)})`));
      }
      const retry = h(
        'button',
        {
          type: 'button',
          disabled: checking,
          onclick: () => {
            if (s.waitingWorker) {
              reloadStop?.abort();
              const request = ++generation;
              reloadStop = new AbortController();
              const controller = reloadStop;
              status.textContent = 'Checking for the offline update…';
              replaceContent(h('button', { type: 'button', onclick: () => controller.abort() }, 'Cancel'));
              void requestOfflineReload(controller.signal).then((started) => {
                if (request !== generation || reloadStop !== controller) return;
                reloadStop = undefined;
                if (started) {
                  status.textContent = 'Updating…';
                  replaceContent(closeButton());
                } else {
                  show(s, controller.signal.aborted ? 'Reload canceled.' : 'The offline update is taking too long. Try again.');
                }
              });
              return;
            }
            startOfflineWorker();
            check(s.tiers, s);
          },
        },
        s.waitingWorker ? 'Reload for offline play' : 'Retry offline play',
      );
      const room = hasRoom(s, s.storedMissing);
      const go = h(
        'button',
        { type: 'button', class: 'primary', disabled: checking || !room, onclick: () => void download(s) },
        checking ? 'Checking…' : `Download ${sizeText(s.wireMissing)}`,
      );
      const remove = h(
        'button',
        {
          type: 'button',
          disabled: checking,
          onclick: () => {
            const removal =
              pendingRemoval ??
              removeOffline(s).then<RemovalResult, RemovalResult>(
                () => ({ ok: true }),
                (error: unknown) => ({ ok: false, error }),
              );
            pendingRemoval = removal;
            void removal.then(() => {
              if (pendingRemoval === removal) pendingRemoval = undefined;
            });
            void followRemoval(removal, s);
          },
        },
        'Remove offline copies',
      );
      replaceContent(
        choices,
        h(
          'p',
          { class: 'meta' },
          checking
            ? 'Download and storage estimates follow the check.'
            : `${sizeText(s.wireMissing)} still needed; about ${sizeText(s.storedMissing)} free space needed for a safe replacement.${room ? '' : ' There is not enough room.'}`,
        ),
        h('p', { class: 'meta' }, 'Video playback needs the internet. You can change tiers later.'),
        h('div', { class: 'buttons' }, closeButton(), !s.complete && go, s.workerProblem && !s.workerBlocked && retry, s.removable && remove),
      );
    };
    const followRemoval = async (removal: Promise<RemovalResult>, previous?: OfflineStatus) => {
      const request = ++generation;
      reloadStop?.abort();
      reloadStop = undefined;
      status.className = '';
      status.textContent = 'Removing offline copies…';
      replaceContent(closeButton());
      const result = await removal;
      if (request !== generation) return;
      if (!result.ok && previous) {
        show(previous, `Could not remove the offline copy: ${String(result.error)}`);
        return;
      }
      // Record deletion separately from the inventory read, which can fail independently.
      check(undefined, undefined, result.ok ? removedMessage : `Could not remove the offline copy: ${String(result.error)}`);
    };
    const download = async (s: OfflineStatus) => {
      const request = ++generation;
      reloadStop?.abort();
      reloadStop = undefined;
      stop.abort();
      stop = new AbortController();
      const bar = h('progress', { max: String(s.wireTotal || 1), value: '0', 'aria-label': 'Verified bytes' });
      const start = 'Preparing the offline copy…';
      const line = h('p', { class: 'meta' }, start);
      replaceContent(bar, line, h('button', { type: 'button', onclick: () => stop.abort() }, 'Cancel'));
      status.className = 'sr-only';
      const speech = progressAnnouncements((text) => (status.textContent = text));
      speech.progress(start);
      try {
        const result = await makeOffline(
          s,
          (p) => {
            bar.value = p.bytes;
            const verified = `${p.done} of ${p.total} files verified`;
            line.textContent = `${verified} · ${sizeText(p.bytes)} of ${sizeText(p.totalBytes)}`;
            speech.progress(verified);
          },
          stop.signal,
        );
        if (request !== generation) return;
        const outcome = result.ok ? 'Files saved. Checking offline play…' : result.message;
        replaceContent(closeButton());
        status.className = '';
        speech.finish(outcome);
        const next = await offlineStatus(s.tiers).catch(() => undefined);
        if (request !== generation) return;
        if (!next && result.ok) status.textContent = 'Files saved. Reopen Play offline to check the copy.';
        if (next && (next.supported || result.ok)) show(next, result.ok ? '' : outcome);
      } catch (e) {
        if (request === generation) show(s, `The offline copy could not finish: ${(e as Error).message}`);
      }
    };
    const check = (tiers?: OfflineTier[], previous?: OfflineStatus, note = '') => {
      if (pendingRemoval) {
        void followRemoval(pendingRemoval, previous);
        return;
      }
      const request = ++generation;
      status.textContent = `${note ? `${note} ` : ''}Checking offline play…`;
      replaceContent(closeButton());
      void offlineStatus(tiers, (s) => {
        if (request === generation) show(s, `${note ? `${note} ` : ''}Checking saved files…`, true);
      })
        .then((s) => {
          if (request === generation) show(s, note);
        })
        .catch((e: unknown) => {
          if (request !== generation) return;
          if (previous) show(previous, `Could not check the selection: ${String(e)}`);
          else {
            status.className = '';
            status.textContent = `${note ? `${note} ` : ''}Could not check the offline inventory: ${String(e)}`;
            replaceContent(closeButton(), h('button', { type: 'button', onclick: () => check(undefined, undefined, note) }, 'Check again'));
          }
        });
    };
    check();
    return body;
  });
  ++generation;
  reloadStop?.abort();
  reloadStop = undefined;
  stop.abort();
}
