// The home page's side of Recently deleted (project/recentlyDeleted.ts): putting a game on the
// shelf just before it is deleted, bringing one back with what the home page remembers about it
// (where it came from, Imported or My games, its import, its rating and note), and the count that
// shows or hides the "Recently deleted…" button.
import { addRecord, loadRecord } from '../../project/storage';
import { browserShelf, keepDeleted, listDeleted, restoreDeleted, type DeletedGame } from '../../project/recentlyDeleted';
import { secretsRevealed } from '../../project/secretGames';
import { isImported, originId, rememberOrigin, setImported } from './homeOrigin';
import { toast } from '../core/ui';
import { batchOf, markBatch } from './importBatch';

/** Returns whether the game's record was saved on the shelf. */
export async function shelve(id: string): Promise<boolean> {
  try {
    const record = await loadRecord(id);
    if (!record) return false;
    await keepDeleted(browserShelf, { id, record, imported: isImported(id), origin: originId(id), batch: batchOf(id) });
    return true;
  } catch {
    return false;
  }
}

/** The games on the shelf that may be listed now. */
export async function shelfList() {
  return listDeleted(browserShelf, await secretsRevealed().catch(() => 0));
}

type Snapshot = Pick<DeletedGame, 'record' | 'origin' | 'imported' | 'batch'>;

async function restore(kept: Snapshot): Promise<void> {
  await addRecord(kept.record);
  const { id } = kept.record;
  rememberOrigin(id, kept.origin);
  setImported(id, kept.imported);
  if (kept.batch) markBatch([id], kept.batch);
  if (kept.imported) (await import('../../imported/noteMoves')).undoRemoval(id);
}

/** Single-game Undo also holds a copy in memory in case the shelf was emptied. */
export async function bringBack(id: string, fallback?: Snapshot): Promise<string | undefined> {
  try {
    const kept = await restoreDeleted(browserShelf, id, restore);
    if (kept) return kept.name;
    if (fallback) {
      await restore(fallback);
      return fallback.record.name;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'ConstraintError') {
      toast('This game is already saved in this browser. Its saved version was kept.', 'error');
      return;
    }
  }
  toast('That game could not be brought back.', 'error');
}
