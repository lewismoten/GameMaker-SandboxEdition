// Renaming a file in the workspace: confirm what keeps the old name, then move the file and its scene slots.
import { referenceName } from '../../project/files';
import type { Project } from '../core/project';
import { renameMessage } from './usedBy';

/** Renames `file` to `name`; false (and nothing touched) when the confirmation is declined. */
export async function renameFile(project: Project, file: string, name: string, confirm: (message: string) => Promise<boolean>): Promise<boolean> {
  const left = renameMessage(project, file, name);
  if (left && !(await confirm(left))) return false;
  const stored = referenceName(project.files, file);
  // Moving the file can change which spelling a scene slot resolves to.
  const slots = project.usesOf(stored);
  project.files.set(name, project.files.get(stored)!);
  project.files.delete(stored);
  project.renameExtras(stored, name);
  if (slots.length) {
    const game = project.game();
    for (const { scene, slot } of slots) game.scenes[scene].files[slot] = name;
    project.saveGame(game);
  }
  return true;
}
