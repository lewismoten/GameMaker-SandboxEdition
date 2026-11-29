// Game folders on the retro PC's disks: which game is in a folder, making it editable (a
// copy on the hard disk when it comes from a floppy or the CD), new and restored game
// folders, and copying a game to a floppy.
import { dosDirName, hdFiles, hdProject, makeGameFolder, restoreInstalled, type HdGame } from '../dos/hardDisk';
import type { EditFolderOptions, FolderGame } from '../host';
import { errorBox } from '../text/textUi';
import { GameFiles } from '../../project/files';
import { Project } from '../../editor/core/project';
import { download } from '../../editor/core/ui';
import { ComputerDrives } from './drives';
import { dosDir } from '../../project/dosDir';
import { sampleFolders } from '../dos/sampleDisk';
import { isBizarreGame } from '../../project/bizarre';

export abstract class ComputerFolders extends ComputerDrives {
  /**
   * Set while the desk saves a designer's work for you: nobody is at the keyboard, so a
   * read-only game is copied to the hard disk without asking, and anything else that would
   * ask a question fails instead.
   */
  quiet = false;

  // Defined by a later layer (see the chain in the header comment).
  abstract writableProject(freshCopy?: boolean): Promise<Project | undefined>;

  workDir(): { drive: string; parts: string[] } {
    return { drive: this.shell.drive, parts: this.shell.cwdOf(this.shell.drive) };
  }

  /** The game in a folder (A:\, C:\GM\X, C:\DOWNLOAD\X, D:\GM\X, D:\GAMEWARE\X). */
  async gameIn(drive: string, parts: string[]): Promise<FolderGame | undefined> {
    const path = `${drive}:\\${parts.join('\\')}`;
    this.opts.onDriveAccess?.(drive);
    if (drive === 'A' && !parts.length) {
      const d = this.inserted;
      if (!d || d.disk.kind === 'blank') return undefined;
      return { title: d.disk.title, files: d.files, where: path, kind: 'disk' };
    }
    // the Sample Disk's Starters: A:\FIRSTSTP (a game on a disk that can't be changed, like the CD's)
    if (drive === 'A' && parts.length === 1) {
      const f = this.inserted?.disk.folders?.find((x) => x.dir === parts[0]);
      return f ? { title: f.entry.title, files: new GameFiles(await this.catalogFiles(f.entry)), where: path, kind: 'disk', catalogId: f.entry.id } : undefined;
    }
    const [top, dir] = parts;
    if (parts.length !== 2 || !dir) return undefined;
    const cat = await this.catalog();
    if (drive === 'C' && top === 'GM') {
      const g = (await this.hdGames()).find((x) => x.dir === dir);
      return g ? { title: g.title, files: await hdFiles(g), where: path, kind: 'hd', hd: g } : undefined;
    }
    if (drive === 'C' && top === 'DOWNLOAD') {
      const g = cat.find((c) => dosDir(c) === dir && this.downloads.has(c.id));
      if (!g) return undefined;
      const free = isBizarreGame(g) || undefined;
      return {
        title: g.title,
        files: new GameFiles(await this.catalogFiles(g)),
        where: path,
        kind: 'shareware',
        notice: g.notice,
        ...(free ? { free, catalogId: g.id } : {}),
      };
    }
    if (drive === 'D' && this.cdIn && top === 'SAMPLES') {
      const f = sampleFolders(cat).find((x) => x.dir === dir);
      return f ? { title: f.entry.title, files: new GameFiles(await this.catalogFiles(f.entry)), where: path, kind: 'cd', catalogId: f.entry.id } : undefined;
    }
    if (drive === 'D' && this.cdIn && (top === 'GAMEWARE' || top === 'GM')) {
      const g = cat.find((c) => c.kind === 'gameware' && c.id.toUpperCase() === dir);
      return g ? { title: g.title, files: new GameFiles(await this.catalogFiles(g)), where: path, kind: 'cd', catalogId: g.id } : undefined;
    }
    return undefined;
  }

  /** A project for editing the game in a folder: copies read-only games to the hard disk first. */
  async editableGameIn(drive: string, parts: string[], { game, freshCopy = false }: EditFolderOptions = {}): Promise<Project | undefined> {
    if (drive === 'A' && !(parts.length && this.inserted?.disk.folders)) return this.writableProject(freshCopy);
    const g = game ?? (await this.gameIn(drive, parts));
    if (!g) {
      if (this.quiet) return undefined;
      await errorBox(this, `There is no game in ${drive}:\\${parts.join('\\')}.`, 'Type MD C:\\GM\\NAME at the DOS prompt to make one.  (C)ontinue');
      return undefined;
    }
    if (g.kind === 'hd') return hdProject(g.hd!);
    if (g.kind === 'shareware' && g.free) {
      // free to change: designed from a copy in C:\GM (the download itself stays as it came)
      const gam = g.files.mainGame();
      // a copy made before (here or with Edit a copy on the home page) is opened again
      const mine = !freshCopy && (await this.hdGames()).find((x) => x.source === 'project' && x.title === g.title);
      if (mine) return hdProject(mine);
      return this.copyToHardDisk(g.title, g.files, gam, undefined, `${g.where} is a free download, kept as it came.`, freshCopy);
    }
    if (g.kind === 'shareware') {
      if (this.quiet) return undefined;
      await errorBox(this, `${g.title} is shareware: it can be played, not changed.`, 'Register it with its author!  (C)ontinue');
      return undefined;
    }
    const gam = g.files.mainGame();
    const why = g.kind === 'disk' ? `${g.where} is on the Sample Disk, which is write-protected.` : `${g.where} is on the CD-ROM, which can't be changed.`;
    return this.copyToHardDisk(g.title, g.files, gam, g.catalogId, why, freshCopy);
  }

  /** Copies a game into C:\GM (or into its installed folder, if it is one of those). */
  protected async copyToHardDisk(
    title: string,
    files: GameFiles,
    gam: string | undefined,
    catalogId: string | undefined,
    why: string,
    freshCopy = false,
  ): Promise<Project | undefined> {
    let existing: HdGame | undefined;
    if (catalogId && !freshCopy) {
      const folders = await this.hdGames();
      const { copiesOf, needsCopyChoice } = await import('../../editor/shell/homeCopies');
      const copies = copiesOf(
        catalogId,
        gam,
        folders.flatMap((f) => (f.copy ? [f.copy] : [])),
      );
      const [copy] = copies;
      if (needsCopyChoice(copies)) {
        if (this.quiet) return undefined;
        for (let i = 0; ; i = (i + 1) % copies.length) {
          const candidate = folders.find((f) => f.projectId === copies[i].id)!;
          const path = `C:\\GM\\${candidate.dir}`;
          const key = await errorBox(this, `${path} - ${candidate.title}`.slice(0, 72), '(O)pen this project   (N)ext match   (E)xit');
          if (key === 'O') return hdProject(candidate);
          if (key !== 'N') return undefined;
        }
      }
      existing = copy ? folders.find((f) => f.projectId === copy.id) : folders.find((f) => f.source === 'installed' && f.catalog?.id === catalogId);
    }
    const dir = existing?.dir ?? dosDirName(gam ?? title);
    const destination = `C:\\GM\\${dir}`;
    const useCopy = existing?.source === 'project';
    const action = freshCopy
      ? '(C)reate a new copy on the hard disk'
      : useCopy
        ? `(O)pen your copy in ${destination}`
        : `(C)opy it to ${destination} on the hard disk`;
    if (!this.quiet) {
      const r = await errorBox(this, why, `${action}   (E)xit`);
      if (r !== (useCopy ? 'O' : 'C') && r !== 'Enter') return undefined;
    }
    if (existing) return hdProject(existing);
    // the copy keeps a catalog game's DOS player look (an original game's player.json)
    const companion = catalogId && gam ? await (await import('../../dosPlayer/catalogPatches')).catalogCompanionById(catalogId, gam) : undefined;
    const project = Project.fromFiles(new GameFiles(files.entries()), title, undefined, companion);
    if (gam) project.gam = gam;
    await project.saveNow();
    if (catalogId) (await import('../../editor/shell/homeOrigin')).rememberOrigin(project.id, catalogId);
    this.opts.onDisksChanged?.();
    return project;
  }

  /** MD C:\GM\NAME makes a new game folder; nothing else can be created here. */
  async makeDir(drive: string, parts: string[]): Promise<string | undefined> {
    if (drive !== 'C' || parts.length !== 2 || parts[0] !== 'GM' || !/^[A-Z0-9_]{1,8}$/.test(parts[1])) {
      return 'Unable to create directory (make game folders as C:\\GM\\NAME, up to 8 letters)';
    }
    if ((await this.hdGames()).some((g) => g.dir === parts[1])) return 'Directory already exists';
    await this.newGameFolder(parts[1]);
    return undefined;
  }

  async newGameFolder(dir: string, title?: string): Promise<Project> {
    const p = await makeGameFolder(dir, title ?? dir);
    this.opts.onDisksChanged?.();
    return p;
  }

  async restoreGame(g: HdGame): Promise<void> {
    await restoreInstalled(g);
  }

  /** Utilities > Transfer: puts a stand-alone copy of a game on the blank disk in A:. */
  async transferToFloppy(game: FolderGame): Promise<boolean> {
    const d = this.inserted;
    if (!d) {
      await errorBox(this, "I can't access the disk!  Did you remember to insert one?", 'Put a blank disk from the disk box in drive A:.  (C)ontinue');
      return false;
    }
    if (d.disk.kind !== 'blank') {
      // the game is already read in, so the disk can come out: a blank one from the disk box goes in
      const r = await errorBox(this, `The disk in drive A: (${d.disk.title}) isn't blank.`, '(S)wap in a blank disk from the disk box   (A)bort');
      if (r !== 'S') return false;
    }
    const project = Project.fromFiles(new GameFiles(game.files.entries()), game.title);
    const gam = game.files.mainGame();
    if (gam) project.gam = gam;
    // the game's DOS player customizations (PLAYHACK's) go with it: on the floppy's copy, and in the download's .EXE
    const { loadProjectPatches } = await import('../../dosPlayer/projectPatches');
    const catalogId = game.hd?.catalog?.id ?? game.catalogId;
    const player = game.hd?.projectId
      ? await loadProjectPatches(game.hd.projectId)
      : catalogId
        ? await (await import('../../dosPlayer/catalogPatches')).catalogPatchesById(catalogId)
        : {};
    if (gam && Object.keys(player).length) {
      const { playerRecord, PLAYER_SECTION } = await import('../../dosPlayer/playerRecord');
      project.setExtras(gam, PLAYER_SECTION, playerRecord(player));
    }
    await project.saveNow();
    await this.swapInProject(project);
    const r = await errorBox(this, 'Transfer Done!', '(D)ownload it too, to run in DOSBox   (C)ontinue');
    if (r === 'D' && gam) {
      try {
        const { name, zip } = await (await import('../../export/exportDos')).exportDos(project.files, { title: game.title, gam, player });
        download(name, zip, 'application/zip');
      } catch (e) {
        await errorBox(this, (e as Error).message.slice(0, 70), '(C)ontinue');
      }
    }
    return true;
  }

  protected async swapInProject(project: Project): Promise<void> {
    this.inserted = {
      disk: {
        id: `project:${project.id}`,
        kind: 'project',
        title: project.name,
        label: project.name,
        color: '#d8d2c0',
        stripe: '#1565c0',
        density: 'HD',
        gam: project.gam,
        bytes: 0,
        writeProtected: false,
        projectId: project.id,
        load: async () => project.files,
      },
      files: project.files,
    };
    this.opts.onDisksChanged?.(`project:${project.id}`);
  }
}
