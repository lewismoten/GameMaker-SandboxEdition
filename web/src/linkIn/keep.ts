// Keeping games received from another site. Edit offers a held copy, while play reuses
// only an unchanged copy previously kept for play from the same origin.
import { alreadyHave } from '../imported/alreadyHave';
import { fingerprintOfFiles, sameGame } from '../imported/fingerprint';
import { allNotes, noteOf, type GameNote } from '../imported/gameNotes';
import { noteImport } from '../imported/noteMoves';
import { listProjects, loadProject, newId, saveProject } from '../project/storage';
import { setImported } from '../editor/shell/homeOrigin';
import { LinkError, keptName, type Mode } from './protocol';
import type { UnpackedGame } from './unpack';
import type { GameFiles } from '../project/files';

const KEY = 'gm-received';

interface Received {
  origin: string;
  mode: Mode;
  at: number;
}

function read(): Record<string, Received> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Received>;
  } catch {
    return {};
  }
}

function remember(id: string, r: Received): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: r }));
  } catch {
    /* not remembered: the next play keeps another copy */
  }
}

/** The project's files are exactly these. */
function sameFiles(a: GameFiles, b: GameFiles): boolean {
  const an = a.names();
  const bn = b.names();
  if (an.length !== bn.length || an.some((n, i) => n !== bn[i])) return false;
  return an.every((n) => {
    const x = a.get(n)!;
    const y = b.get(n)!;
    return x.length === y.length && x.every((v, i) => v === y[i]);
  });
}

/** A copy of this game from this origin, kept for play earlier and unchanged since. */
async function earlierCopy(game: UnpackedGame, origin: string): Promise<string | undefined> {
  for (const [id, r] of Object.entries(read())) {
    if (r.origin !== origin || r.mode !== 'play') continue;
    const p = await loadProject(id).catch(() => undefined);
    if (p && p.record.gam === game.gam && sameFiles(p.files, game.files)) return id;
  }
  return undefined;
}

/** The most recently saved matching import, including copies made before fingerprints were kept. */
export async function heldEditCopy(game: UnpackedGame, origin: string) {
  const received = read();
  const notes = allNotes();
  const saved = await listProjects().catch(() => {
    throw new LinkError('This browser could not check your saved games for an existing copy.', 'storage');
  });
  const projects = saved.filter((p) => !received[p.id] || received[p.id].origin === origin);
  // Only consider notes for projects still here. ZIP imports have no sending site.
  const eligible: Record<string, GameNote> = {};
  for (const p of projects) if (notes[p.id]) eligible[p.id] = notes[p.id];
  const id = alreadyHave(fingerprintOfFiles(Object.fromEntries(game.files.entries())), eligible);
  return (
    projects.find((p) => p.id === id) ?? projects.find((p) => received[p.id] && !notes[p.id]?.fingerprint && p.gam.toLowerCase() === game.gam.toLowerCase())
  );
}

/** Opens the chosen copy or keeps a new one. Play reuses only an unchanged play copy. */
export async function keepGame(game: UnpackedGame, origin: string, mode: Mode, chosenCopy?: string): Promise<string> {
  const again = chosenCopy ?? (mode === 'play' ? await earlierCopy(game, origin) : undefined);
  const fingerprint = fingerprintOfFiles(Object.fromEntries(game.files.entries()));
  if (again) {
    if (!noteOf(again).fingerprint) {
      // An old edit copy can match by filename alone. Verify its contents before attaching a fingerprint.
      const stored = chosenCopy ? await loadProject(again) : undefined;
      if (chosenCopy && !stored) throw new LinkError('That copy is no longer in this browser.', 'storage');
      if (!stored || sameGame(fingerprintOfFiles(stored.record.files), fingerprint)) noteImport(again, origin, fingerprint);
    }
    return again;
  }
  const id = newId();
  try {
    await saveProject(id, keptName(game.title, origin), game.gam, game.files, game.companion);
  } catch {
    throw new LinkError('This browser would not keep the game (its storage may be full or switched off, as in some private windows).', 'storage');
  }
  noteImport(id, origin, fingerprint);
  setImported(id, true);
  remember(id, { origin, mode, at: Date.now() });
  return id;
}
