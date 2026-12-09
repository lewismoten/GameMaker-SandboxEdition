// "Recently deleted…" on My games and Imported: the games deleted in the last 7 days, each with
// when it went, its size and the days left, a Restore button that brings it back exactly as it
// was, and Empty now to let them all go. The dialog says how much room they take in this browser.
import { confirmDialog, h, keepEnterOnButton, modal, toast } from '../core/ui';
import { browserShelf, daysLeft, emptyDeleted } from '../../project/recentlyDeleted';
import { bringBack, shelfList } from './deletedShelf';

/** "3.4 MB" */
function sizeText(n: number): string {
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function restoreRow(id: string, scrollContainer: HTMLElement) {
  const name = h('strong');
  const details = h('small');
  const presses = new Map<number, { bounds: DOMRect; x: number; y: number; pointerType: string }>();
  let canceledTouchPress = false;
  const cancelOutside = (pointerId: number, press: { bounds: DOMRect; x: number; y: number; pointerType: string }) => {
    const { bounds, x, y, pointerType } = press;
    if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) {
      // Touch can still click its original target after losing capture; remember the cancel.
      if (pointerType === 'touch') canceledTouchPress = true;
      button.releasePointerCapture(pointerId);
    }
  };
  const checkScrolledPresses = () => {
    // Scrolling moves the row without moving the pointer; use the button's current bounds.
    for (const [pointerId, press] of presses) cancelOutside(pointerId, { ...press, bounds: button.getBoundingClientRect() });
  };
  const button = h(
    'button',
    {
      type: 'button',
      dataset: { gameId: id },
      onpointerdown: (event: PointerEvent) => {
        // Keep the release/click on this button when another restore recenters the dialog.
        if (event.button !== 0) return;
        canceledTouchPress = false;
        button.setPointerCapture(event.pointerId);
        if (!presses.size) scrollContainer.addEventListener('scroll', checkScrolledPresses);
        presses.set(event.pointerId, {
          bounds: button.getBoundingClientRect(),
          x: event.clientX,
          y: event.clientY,
          pointerType: event.pointerType,
        });
      },
      onpointermove: (event: PointerEvent) => {
        const press = presses.get(event.pointerId);
        if (!press) return;
        press.x = event.clientX;
        press.y = event.clientY;
        // Test movement against the pressed bounds so a redraw moving the edge cannot cancel.
        cancelOutside(event.pointerId, press);
      },
      onlostpointercapture: (event: PointerEvent) => {
        presses.delete(event.pointerId);
        if (!presses.size) scrollContainer.removeEventListener('scroll', checkScrolledPresses);
      },
      onkeydown: (event: KeyboardEvent) => {
        if (event.key === 'Enter' && event.repeat) event.preventDefault();
        else keepEnterOnButton(event);
      },
    },
    'Restore',
  );
  const element = h('div', { class: 'rd-item' }, h('div', { class: 'rd-what' }, name, details), button);
  return {
    element,
    name,
    details,
    button,
    get canceledTouchPress() {
      return canceledTouchPress;
    },
  };
}

type DrawShelf = (fromRow?: { id: string; index: number; dialogHadFocus: boolean }, completedRestoreId?: string) => Promise<void>;
let drawVisibleShelf: DrawShelf | undefined;
// A restore can still be reading the shelf when its dialog is closed and reopened.
const restoringIds = new Set<string>();

/** Shows the shelf; `refresh` redraws the home page's lists after a game comes back or the shelf is emptied.
 * Calls `onDismiss` when the dialog closes, then waits for pending work before returning the
 * last restored game's ID, so the caller can refocus its tile after the home refresh. */
export async function showRecentlyDeleted(refresh: () => unknown, onDismiss?: () => void): Promise<string | undefined> {
  let restoredId: string | undefined;
  let draw: DrawShelf | undefined;
  const pending = new Set<Promise<void>>();
  const run = async (work: () => Promise<void>) => {
    const operation = work();
    pending.add(operation);
    try {
      await operation;
    } finally {
      pending.delete(operation);
    }
  };
  await modal<void>('Recently deleted', (close) => {
    const body = h('div', { class: 'rd-list' });
    const rows = new Map<string, ReturnType<typeof restoreRow>>();
    const info = h('p', { 'aria-live': 'polite' });
    const empty = h('button', { type: 'button', class: 'danger', disabled: true }, 'Empty now');
    const closeButton = h('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => close(undefined) }, 'Close');
    const focusCloseIfEmptyUnavailable = (unavailable: boolean, afterConfirmation = false) => {
      const focused = document.activeElement;
      // Closing a confirmation leaves focus on the page if its opener was disabled meanwhile.
      if (unavailable && (focused === empty || (afterConfirmation && focused === document.body))) closeButton.focus();
    };
    let latestDraw = 0;
    draw = async (fromRow, completedRestoreId) => {
      // A restore started in a dismissed dialog also supplies this dialog's close destination.
      if (completedRestoreId !== undefined) restoredId = completedRestoreId;
      const request = ++latestDraw;
      const list = await shelfList();
      if (draw !== drawVisibleShelf || request !== latestDraw) return;
      const total = list.reduce((sum, g) => sum + g.bytes, 0);
      info.textContent = list.length
        ? `A deleted game stays here for 7 days, with its files, notes and checkpoints, then goes for good. ${list.length === 1 ? 'This game takes' : `These ${list.length} games take`} ${sizeText(total)} in this browser.`
        : 'Nothing was deleted in the last 7 days.';
      // Capture focus after the async work, before removing rows or disabling Empty now.
      const focused = document.activeElement;
      const focusedId = focused instanceof HTMLButtonElement && body.contains(focused) ? focused.dataset.gameId : undefined;
      const moveFocus = focusedId !== undefined || (fromRow?.dialogHadFocus && focused === body.closest('dialog'));
      focusCloseIfEmptyUnavailable(!list.length);
      empty.disabled = !list.length;
      // Remove departed rows first so an index shift never detaches a button mid-press.
      const ids = new Set(list.map((g) => g.id));
      for (const [id, row] of rows) {
        if (ids.has(id)) continue;
        row.element.remove();
        rows.delete(id);
      }
      list.forEach((g, index) => {
        let row = rows.get(g.id);
        if (!row) {
          row = restoreRow(g.id, body);
          rows.set(g.id, row);
        }
        row.name.textContent = g.name;
        const days = daysLeft(g);
        row.details.textContent = `Deleted ${new Date(g.deletedAt).toLocaleDateString()} · ${sizeText(g.bytes)} · ${days} ${days === 1 ? 'day' : 'days'} left${g.imported ? ' · was under Imported' : ''}`;
        row.button.setAttribute('aria-label', `Restore ${g.name}`);
        row.button.onclick = (event) => {
          // Keyboard activation has detail 0 and remains available after a canceled touch.
          if (row.canceledTouchPress && event.detail > 0) return;
          if (restoringIds.has(g.id)) return;
          restoringIds.add(g.id);
          return run(async () => {
            const dialogHadFocus = document.activeElement === body.closest('dialog');
            const result = await bringBack(g.id);
            if (result) {
              restoredId = g.id;
              if (!result.alreadyRestored) toast(`Brought back “${result.name}”.`);
            }
            await refresh();
            // A reopened shelf has its own rows and focus, even when this restore started here.
            await drawVisibleShelf?.(drawVisibleShelf === draw ? { id: g.id, index, dialogHadFocus } : undefined, result ? g.id : undefined);
          }).finally(() => restoringIds.delete(g.id));
        };
        const current = body.children.item(index);
        if (current !== row.element) body.insertBefore(row.element, current);
      });
      if (moveFocus) {
        const focusId = focusedId ?? fromRow?.id;
        let index = list.findIndex((g) => g.id === focusId);
        // Only the clicked game's removal may move focus to an adjacent Restore button.
        // A different game restored in another tab leaves Close as the safe destination.
        if (index < 0 && fromRow && focusId === fromRow.id) index = Math.min(fromRow.index, list.length - 1);
        const restore = body.children[index]?.querySelector('button');
        (restore ?? closeButton).focus();
      }
    };
    empty.onclick = () =>
      run(async () => {
        const confirmed = await confirmDialog(
          'Empty Recently deleted',
          'These games will be gone for good, with their files, notes and checkpoints.',
          'Empty now',
        );
        focusCloseIfEmptyUnavailable(empty.disabled, true);
        if (!confirmed) return;
        await emptyDeleted(browserShelf);
        toast('Emptied Recently deleted.');
        await refresh(); // the page's button hides at once
        await drawVisibleShelf?.();
      });
    drawVisibleShelf = draw;
    void draw();
    return [info, body, h('div', { class: 'buttons' }, empty, closeButton)];
  });
  if (drawVisibleShelf === draw) drawVisibleShelf = undefined;
  onDismiss?.();
  await Promise.all(pending);
  return restoredId;
}
