// "Import history…" on the Imported tab: the last 20 imports (when, from where, how many came in,
// how many were left out as already held, which failed and why), with a way to clear them and,
// while the dialog stays open, an Undo that brings the cleared list back.
// The dialog stays until closed, so a failure can be read after the import's own dialog is gone.
import { h, modal } from '../core/ui';
import { clearImportHistory, importHistory, recordText, restoreImportHistory, type ImportRecord } from '../../imported/importHistory';

export async function showImportHistory(): Promise<void> {
  await modal<void>('Import history', (close) => {
    const list = importHistory();
    const body = h('div', { class: 'ih-list', 'data-list-area': 'imports' });
    let cleared: ImportRecord[] | undefined;
    // A restore this browser would not save keeps `cleared`, so Undo clear can be tried again.
    let restoreFailed = false;
    // A clear this browser would not save leaves the list as it was, with no Undo to offer.
    const failure = h('p', { role: 'status' }, 'Could not clear the list: this browser would not save the change.');
    failure.hidden = true;
    const draw = () => {
      const now = importHistory();
      body.replaceChildren(
        ...(now.length
          ? now.map((r) =>
              h(
                'section',
                { class: 'ih-item' },
                h('h3', null, new Date(r.at).toLocaleString()),
                h('p', null, `${recordText(r)}. From ${r.source}.`),
                r.failed.length
                  ? h(
                      'details',
                      { class: 'ic-notes' },
                      h('summary', null, `Not imported (${r.failed.length})`),
                      h('ul', null, ...r.failed.map((f) => h('li', null, f))),
                    )
                  : null,
              ),
            )
          : [
              h(
                'p',
                { role: 'status' },
                restoreFailed
                  ? 'Could not bring the list back: this browser would not save it. Undo clear can be tried again until you close this.'
                  : cleared
                    ? 'Cleared. Undo clear brings the list back until you close this.'
                    : 'No imports are remembered.',
              ),
            ]),
      );
    };
    draw();
    const clear = h(
      'button',
      {
        type: 'button',
        class: 'danger',
        disabled: !list.length,
        onclick: () => {
          if (cleared) {
            restoreFailed = !restoreImportHistory(cleared);
            if (restoreFailed) return draw();
            cleared = undefined;
            clear.className = 'danger';
            clear.textContent = 'Clear history';
          } else {
            cleared = clearImportHistory();
            failure.hidden = !!cleared;
            if (!cleared) return;
            clear.className = '';
            clear.textContent = 'Undo clear';
          }
          draw();
        },
      },
      'Clear history',
    );
    return [
      h('p', null, 'The last 20 imports, kept in this browser. Clearing this list does not remove any game.'),
      body,
      failure,
      h('div', { class: 'buttons' }, clear, h('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => close(undefined) }, 'Close')),
    ];
  });
}
