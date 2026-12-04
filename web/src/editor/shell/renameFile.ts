// Renaming a file in the workspace: confirm what keeps the old name, then move the file and its scene slots.
import { normalize } from '../../project/files';
import type { Project } from '../core/project';
import { renameMessage } from './usedBy';

/** Renames `file` to `name`; false (and nothing touched) when the confirmation is declined. */
export async function renameFile(project: Project, file: string, name: string, confirm: (message: string) => Promise<boolean>): Promise<boolean> {
  const left = renameMessage(project, file, name);
  if (left && !(await confirm(left))) return false;
  project.files.set(name, project.files.get(file)!);
  project.files.delete(file);
  project.renameExtras(file, name);
  // Point the scenes that used the old name at the new one.
  const game = project.game();
  let changed = false;
  for (const s of game.scenes)
    s.files.forEach((f, i) => {
      if (normalize(f) === file) {
        s.files[i] = name;
        changed = true;
      }
    });
  if (changed) project.saveGame(game);
  return true;
}
