// The designers' file handling in text mode (WINDIO.C's loadany, saveany and delany):
// files are read from and written to the game area, a game folder such as C:\GM\SAMPLE.
import type { RetroHost } from '../host';
import { browseFile, type Picked } from './picker';
import { file } from './vfs';
import { errorBox } from '../text/textUi';
import { gameArea } from '../gm';
import type { Project } from '../../editor/core/project';
import { unlockAchievement } from '../../achievements';

type Folder = { drive: string; parts: string[] };

export class WorkArea {
  /** The folder files were last loaded from or saved to. */
  folder: Folder;
  /** The file being edited (curfile), lower case, or ''. */
  curfile = '';
  private project?: Project;
  /** Catalog media that supplied bytes in this folder before there was a saved copy. */
  private originalId?: string;

  constructor(private h: RetroHost) {
    this.folder = gameArea(h);
  }

  /** A copy chosen for this session, including when the picker started on the CD. */
  get projectName(): string | undefined {
    return this.project?.name;
  }

  private sameFolder(at: Folder): boolean {
    return at.drive === this.folder.drive && at.parts.join('\\') === this.folder.parts.join('\\');
  }

  /** List the working copy's files even when the picker reached it through the original disk. */
  browse(question: string, exts: string[], start = this.folder, allowNew = false): Promise<Picked | null> {
    const listDir = (drive: string, parts: string[]) =>
      this.project && this.sameFolder({ drive, parts })
        ? Promise.resolve(this.project.files.entries().map(([name, bytes]) => file(name, bytes.length)))
        : this.h.fs.listDir(drive, parts);
    return browseFile(this.h, { listDir }, question, exts, start, { allowNew });
  }

  private async pick(question: string, ext: string, allowNew: boolean): Promise<Picked | null> {
    const picked = await this.browse(question, [ext], this.folder, allowNew);
    if (!picked) return null;
    if (picked.drive === 'C' && picked.parts.length < 2) {
      await errorBox(this.h, 'Choose a game folder first (such as SAMPLE\\).', '(C)ontinue');
      return null;
    }
    return picked;
  }

  /** loadany: picks a file and returns its bytes. */
  async load(question: string, ext: string): Promise<Uint8Array | null> {
    const picked = await this.pick(question, ext, false);
    if (!picked) return null;
    const source = await this.source(picked);
    if (!source) return null;
    const bytes = source.files.get(picked.name);
    if (!bytes) {
      await errorBox(this.h, `I can't find ${picked.name.toUpperCase()}!`, '(C)ontinue');
      return null;
    }
    this.useFolder(picked, source.project);
    this.originalId = source.originalId;
    this.curfile = picked.name.toLowerCase();
    return bytes.slice();
  }

  /** saveany: asks for a name (offering the current one) and writes the file. */
  async save(question: string, ext: string, bytes: Uint8Array): Promise<boolean> {
    const picked = await this.pick(question, ext, true);
    if (!picked) return false;
    let name = picked.name.toLowerCase();
    if (!name.includes('.')) name += `.${ext}`;
    if (!/^[a-z0-9_$~!#%&-]{1,8}\.[a-z0-9]{1,3}$/.test(name)) {
      await errorBox(this.h, `${name.toUpperCase()} is not a DOS file name.`, '(C)ontinue');
      return false;
    }
    if (picked.exists && (name !== this.curfile || !this.sameFolder(picked))) {
      const r = await errorBox(this.h, `${name.toUpperCase()} already exists.  Write over it?`, '(Y)es  (N)o');
      if (r !== 'Y') return false;
    }
    const project = await this.writable(picked, this.sameFolder(picked) ? this.originalId : undefined);
    if (!project) return false;
    project.files.set(name, bytes);
    await project.saveNow();
    this.useFolder(picked, project);
    this.curfile = name;
    return true;
  }

  /** Writes a file by name into the current game folder (fopen/fwrite). */
  async write(name: string, bytes: Uint8Array, confirmedCopy = false): Promise<boolean> {
    let originalId = this.originalId;
    if (confirmedCopy && !this.project && !originalId && this.curfile) {
      // The leave dialog offered a new copy for a named disk buffer already open before a WorkArea read.
      const game = await this.h.gameIn(this.folder.drive, this.folder.parts);
      if (game?.files.has(this.curfile)) originalId = game.catalogId;
    }
    const project = await this.writable(this.folder, originalId);
    if (!project) return false;
    this.project = project;
    this.originalId = undefined;
    project.files.set(name.toLowerCase(), bytes);
    await project.saveNow();
    unlockAchievement('make-save');
    return true;
  }

  /** A file in the current game folder, if it is there. */
  async read(name: string): Promise<Uint8Array | undefined> {
    const source = await this.source(this.folder);
    if (!source) return undefined;
    this.project = source.project;
    const bytes = source.files.get(name);
    if (bytes) this.originalId = source.originalId;
    return bytes?.slice();
  }

  private async source(at: Folder) {
    if (this.project && this.sameFolder(at)) return { project: this.project, files: this.project.files, originalId: undefined };
    const game = await this.h.gameIn(at.drive, at.parts);
    if (!game) return undefined;
    // Keep reading the original once it supplied the buffer, even if a copy appears.
    const usingOriginal = this.originalId && this.sameFolder(at) && this.originalId === game.catalogId;
    const project = usingOriginal ? undefined : await this.h.savedDesignerProject(game);
    return { project, files: project?.files ?? game.files, originalId: project ? undefined : game.catalogId };
  }

  /** delany */
  async remove(question: string, ext: string): Promise<boolean> {
    const picked = await this.pick(question, ext, false);
    if (!picked) return false;
    const name = picked.name.toLowerCase();
    const r = await errorBox(this.h, `Really delete ${name.toUpperCase()}?`, '(Y)es  (N)o');
    if (r !== 'Y') return false;
    const project = await this.writable(picked);
    if (!project) return false;
    project.files.delete(name);
    await project.saveNow();
    if (this.sameFolder(picked) && this.curfile === name) this.curfile = '';
    return true;
  }

  /** The project behind a folder, copied to the hard disk first if it is read-only. */
  private async writable(at: Folder, originalId?: string): Promise<Project | undefined> {
    if (this.project && this.sameFolder(at)) return this.project;
    return this.h.editableGameIn(at.drive, at.parts, originalId);
  }

  useFolder(at: Folder, project?: Project): void {
    this.project = project;
    this.originalId = undefined;
    this.curfile = '';
    this.folder = { drive: at.drive, parts: [...at.parts] };
  }
}
