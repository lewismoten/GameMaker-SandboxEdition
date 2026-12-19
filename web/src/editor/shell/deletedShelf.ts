// The home page's side of Recently deleted (project/recentlyDeleted.ts): putting a game on the
// shelf just before it is deleted, bringing one back with what the home page remembers about it
// (where it came from, Imported or My games, its import, its rating and note), and the count that
// shows or hides the "Recently deleted…" button.
import { addRecord, deleteProject, loadRecord, matchesSavedRecord, newId, savedProjectIds } from '../../project/storage';
import { browserShelf, keepDeleted, listDeleted, restoreDeleted, type DeletedGame } from '../../project/recentlyDeleted';
import { secretsRevealed } from '../../project/secretGames';
import { isImported, originId, rememberOrigin, setImported } from './homeOrigin';
import { toast } from '../core/ui';
import { batchOf, markBatch } from './importBatch';

/**
 * The shelf holds one entry per game ID. If an older deletion of this ID is still there (a restore
 * hit a conflict and kept it), move it to a new ID as "X (restored)" so the newer deletion can't overwrite it.
 */
export async function keepOlderCopy(id: string): Promise<void> {
  const older = await browserShelf.get(id);
  if (!older || older.deleting) return;
  const copyId = newId();
  const record = { ...older.record, id: copyId, name: `${older.record.name} (restored)` };
  await keepDeleted(browserShelf, { ...older, id: copyId, entryId: undefined, record }, older.deletedAt);
  await browserShelf.remove(id, older);
}

/** A shelf entry can be recovered as a duplicate only after Delete releases the live record. */
export async function deleteToShelf(id: string): Promise<boolean> {
  const entryId = newId();
  try {
    const record = await loadRecord(id);
    if (!record) return false;
    await keepOlderCopy(id);
    await keepDeleted(browserShelf, { id, entryId, deleting: true, record, imported: isImported(id), origin: originId(id), batch: batchOf(id) });
  } catch {
    return false;
  }
  await deleteProject(id);
  // If the tab closes here, the next shelf read can confirm the deletion by its missing live ID.
  await browserShelf.finishDelete(id, entryId).catch(() => {});
  return true;
}

/** The games on the shelf that may be listed now. */
export async function shelfList() {
  const open = await secretsRevealed().catch(() => 0);
  const list = await listDeleted(browserShelf, open);
  if (!list.length) return list;
  const saved = await savedProjectIds().catch(() => undefined);
  if (!saved) return list;
  let reconciled = false;
  for (const row of list) {
    if (!saved.has(row.id)) {
      if (row.deleting && row.entryId) await browserShelf.finishDelete(row.id, row.entryId);
      continue;
    }
    if (row.deleting) continue;
    const kept = await browserShelf.get(row.id);
    if (!kept || !(await matchesSavedRecord(kept.record))) continue;
    if (await browserShelf.remove(row.id, row)) {
      alreadyRestored(kept.name);
    }
    reconciled = true;
  }
  return reconciled ? listDeleted(browserShelf, open) : list;
}

class RestoreBlocked extends Error {}

type Snapshot = Pick<DeletedGame, 'record' | 'origin' | 'imported' | 'batch'>;

function alreadyRestored(name: string): void {
  toast(`“${name}” was already restored. Removed it from Recently deleted.`);
}

async function restore(kept: Snapshot | DeletedGame): Promise<'restored' | 'matched'> {
  const fromShelf = 'deletedAt' in kept;
  const { id } = kept.record;
  if (fromShelf && kept.deleting && kept.entryId) {
    if (await loadRecord(id)) throw new RestoreBlocked('The game is still saved. Its deleted copy was kept.');
    await browserShelf.finishDelete(id, kept.entryId);
  }
  const notes = kept.imported ? await import('../../imported/noteMoves') : undefined;
  try {
    await addRecord(kept.record);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'ConstraintError')) throw error;
    if (!fromShelf) throw new RestoreBlocked('This game is already saved in this browser. Its saved version was kept.');
    if (await matchesSavedRecord(kept.record)) return 'matched';
    throw new RestoreBlocked('The saved game differs from the deleted copy. Both were kept.');
  }
  rememberOrigin(id, kept.origin);
  setImported(id, kept.imported);
  if (kept.batch) markBatch([id], kept.batch);
  notes?.undoRemoval(id);
  return 'restored';
}

/** Single-game Undo also holds a copy in memory in case the shelf was emptied. */
export async function bringBack(id: string, fallback?: Snapshot): Promise<{ name: string; alreadyRestored: boolean } | undefined> {
  try {
    let matched = false;
    const kept = await restoreDeleted(browserShelf, id, async (g) => {
      matched = (await restore(g)) === 'matched';
    });
    if (kept) {
      if (matched) alreadyRestored(kept.name);
      return { name: kept.name, alreadyRestored: matched };
    }
    if (fallback) {
      await restore(fallback);
      return { name: fallback.record.name, alreadyRestored: false };
    }
    // Another shelf read can finish the cleanup while an older dialog still offers Restore.
    const saved = await loadRecord(id);
    if (saved) {
      toast('The game is already saved and is no longer in Recently deleted.');
      return { name: saved.name, alreadyRestored: true };
    }
  } catch (error) {
    toast(error instanceof RestoreBlocked ? error.message : 'That game could not be brought back.', 'error');
    return;
  }
  toast('That game is no longer in Recently deleted.');
}
