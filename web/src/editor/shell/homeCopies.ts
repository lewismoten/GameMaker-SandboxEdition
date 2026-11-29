// "Edit a copy" when you already have a copy: it's easy to make a second, third and fourth
// copy of the same game by mistake, so first offer the ones you have.
import './homeCopies.css';
import { h, modal } from '../core/ui';
import { listProjects } from '../../project/storage';
import { allNotes } from '../../imported/gameNotes';
import { receivedGames } from '../../linkIn/receipts';
import { isImported, originId } from './homeOrigin';
import { editedWhen } from './homeTime';

interface CopyRecord {
  id: string;
  name: string;
  gam: string;
  updated: number;
}

/**
 * Catalog copies first, then older projects identified only by .gam name. Each group is newest first.
 */
export function copiesOf(
  catalogId: string,
  gam: string | null | undefined,
  projects: CopyRecord[],
  origin: (id: string) => string | undefined = originId,
): CopyRecord[] {
  const name = gam?.toLowerCase();
  const received = receivedGames();
  const notes = allNotes();
  const verified: CopyRecord[] = [];
  const legacy: CopyRecord[] = [];
  for (const p of projects) {
    const from = origin(p.id);
    if (from === catalogId) verified.push(p);
    else if (!from && name && p.gam.toLowerCase() === name && !isImported(p.id) && !received[p.id] && !notes[p.id]?.source && !notes[p.id]?.fingerprint) {
      legacy.push(p);
    }
  }
  const newest = (a: CopyRecord, b: CopyRecord) => b.updated - a.updated;
  return [...verified.sort(newest), ...legacy.sort(newest)];
}

/** Several filenames agree, but none identifies the catalog game they came from. */
export function needsCopyChoice(copies: CopyRecord[]): boolean {
  return copies.length > 1 && !originId(copies[0].id);
}

/**
 * Asks before making another copy when there are some already. Resolves with a copy to open,
 * 'new' to make a new copy anyway, or undefined (canceled). With no copies, 'new' at once.
 */
export async function chooseCopy(title: string, catalogId: string, gam: string | null | undefined): Promise<CopyRecord | 'new' | undefined> {
  const copies = copiesOf(catalogId, gam, await listProjects().catch(() => []));
  if (!copies.length) return 'new';
  const ambiguous = needsCopyChoice(copies);
  return modal<CopyRecord | 'new'>(
    copies.length === 1 ? `You already have a copy of ${title}` : `You already have ${copies.length} copies of ${title}`,
    (close) => [
      h('p', { class: 'copies-intro' }, 'Pick up where you left off, or start a fresh copy from the original.'),
      h(
        'ul',
        { class: 'copies-list' },
        ...copies.map((c, i) =>
          h(
            'li',
            null,
            h('span', { class: 'copies-name' }, h('b', null, c.name), h('small', null, editedWhen(c.updated))),
            h('button', { class: !ambiguous && i === 0 ? 'primary' : '', autofocus: !ambiguous && i === 0, onclick: () => close(c) }, 'Open'),
          ),
        ),
      ),
      h(
        'div',
        { class: 'copies-actions' },
        h('button', { onclick: () => close('new') }, '+ Make another copy'),
        h('button', { autofocus: ambiguous, onclick: () => close(undefined) }, 'Cancel'),
      ),
    ],
  );
}
