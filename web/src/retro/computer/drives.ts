// The retro PC's parts and its drives: the screen modes, the keyboard queue, and the file
// system with A: (the floppy in the drive), C: (the hard disk, with Game-Maker installed
// and your games) and D: (the Game-Maker CD), filled lazily from the game files.
// The PC is one class in layers, each extending the one before: drives -> folders (game
// folders on the disks) -> Computer (power, running programs, in computer.ts).
import './monitor.css';
import { TextScreen } from '../text/textScreen';
import { TextKeys } from '../text/textInput';
import { Shell, type ProgramLocation } from '../dos/shell';
import { FileSystem, file, folder, liveFolder, textFile, deskDate, DOS_DATE, type DosNode, type ProgramRef } from '../dos/vfs';
import { hardDiskGames, hdFiles, type HdGame } from '../dos/hardDisk';
import { Downloads, type InsertedDisk } from '../host';
import type { Disk } from '../dos/disks';
import { sampleFolders, type SampleFolder } from '../dos/sampleDisk';
import { loadCatalog, loadLeanGameList, loadHostedGame, type CatalogEntry, GameFiles } from '../../project/files';
import { Vga } from '../../vga/shared/vga';
import { h } from '../../editor/core/ui';
import type { GmInstallEntry } from '../../../scripts/cdGames';
import { MonitorMode, ComputerOptions, AUTOEXEC, CONFIG_SYS } from './setup';
import bbsGifs from '../bbs/gallery.json';
import { TTY_INFO } from '../bbs/ttyInfo';
import { flagsBakNodes } from '../hacks/flagsBackup';
import { deskFilesReady, gameDownloadNodes, imagesDiz, playgameReg, utilityFolders } from '../hacks/deskFiles';
import { dosDir } from '../../project/dosDir';
import { gmProgramRef } from '../dos/gmPrograms';

export abstract class ComputerDrives {
  // Defined by a later layer (see the chain in the header comment).
  abstract run(ref: ProgramRef, _args: string[], at: ProgramLocation, fromTour?: boolean): Promise<void>;
  abstract makeDir(drive: string, parts: string[]): Promise<string | undefined>;

  readonly screen: TextScreen;
  readonly keys = new TextKeys();
  readonly fs = new FileSystem();
  readonly downloads = new Downloads();
  readonly shell: Shell;
  protected inserted?: InsertedDisk;
  protected cdIn = false;
  protected textEl: HTMLCanvasElement;
  protected layer: HTMLElement;
  protected vgaScreen?: Vga;
  protected mode: MonitorMode = 'off';
  protected gmIndex?: Promise<GmInstallEntry[]>;
  protected gmFiles = new Map<string, Promise<Uint8Array | undefined>>();
  protected audioCtx?: AudioContext;
  busy = false;
  powered = false;

  constructor(
    readonly monitor: HTMLElement,
    protected opts: ComputerOptions,
  ) {
    this.textEl = h('canvas', { class: 'crt-text', tabIndex: 0, 'aria-label': 'Computer screen. The program reads your keys; Shift+Tab leaves it' });
    this.layer = h('div', { class: 'crt-layer' });
    // .crt-picture: what the tube shows, which the desk curves like the glass
    monitor.append(h('div', { class: 'crt-picture' }, this.textEl, this.layer));
    this.screen = new TextScreen(this.textEl);
    // Draw the text as large as it is shown, so it stays sharp at any size.
    // (measured as shown, after any scaling of the desk around it)
    const fit = () => this.screen.setScale((this.textEl.getBoundingClientRect().width * devicePixelRatio) / 640);
    const watch = new ResizeObserver(fit);
    watch.observe(this.textEl);
    const onResize = () => requestAnimationFrame(fit);
    addEventListener('resize', onResize);
    this.unwatch = () => {
      watch.disconnect();
      removeEventListener('resize', onResize);
    };
    this.screen.clear(0);
    this.screen.cursorVisible = false;
    this.keys.attach(this.textEl);
    this.shell = new Shell({
      screen: this.screen,
      onNotice: opts.onNotice,
      keys: this.keys,
      fs: this.fs,
      run: (ref, args, at, fromTour) => this.run(ref, args, at, fromTour),
      makeDir: (drive, parts) => this.makeDir(drive, parts),
    });
    this.downloads.onChange = () => this.opts.onDisksChanged?.();
    this.fs.onAccess = (drive) => this.opts.onDriveAccess?.(drive);
    this.buildDrives();
    this.setMode('off');
  }

  private unwatch: () => void;

  /**
   * Done with this PC (switched off): its screen's timers, its keyboard, its listeners and
   * its picture on the monitor all go. Switching on again makes a new one.
   */
  dispose(): void {
    this.unwatch();
    this.keys.detach();
    this.screen.destroy();
    this.vgaScreen?.destroy();
    this.vgaScreen = undefined;
    this.textEl.closest('.crt-picture')?.remove();
  }

  focus(): void {
    if (this.mode === 'text') this.textEl.focus();
  }

  protected setMode(mode: MonitorMode): void {
    this.mode = mode;
    this.monitor.dataset.mode = mode;
    this.textEl.hidden = mode !== 'text' && mode !== 'off';
    this.layer.hidden = mode === 'text' || mode === 'off';
    this.opts.onModeChange?.(mode);
    if (mode === 'text') queueMicrotask(() => this.textEl.focus());
  }

  // ---- power ------------------------------------------------------------------------

  insertDisk(disk: Disk, files: GameFiles): void {
    this.inserted = { disk, files };
    this.diskWatchers.forEach((f) => f());
  }

  eject(): Disk | undefined {
    const d = this.inserted?.disk;
    this.inserted = undefined;
    if (d) this.diskWatchers.forEach((f) => f());
    return d;
  }

  private diskWatchers = new Set<() => void>();

  /** Calls `fn` whenever a disk goes into drive A: or comes out; returns the call that stops it. */
  watchDisk(fn: () => void): () => void {
    this.diskWatchers.add(fn);
    return () => this.diskWatchers.delete(fn);
  }

  insertCd(): void {
    this.cdIn = true;
  }

  ejectCd(): void {
    this.cdIn = false;
  }

  get cdInserted(): boolean {
    return this.cdIn;
  }

  disk(): InsertedDisk | undefined {
    if (this.inserted) this.opts.onDriveAccess?.('A');
    return this.inserted;
  }

  protected buildDrives(): void {
    // `date`: when the folder came to be (a download's arrival); the CD's are as shipped
    const gameFolder = (g: CatalogEntry, date = DOS_DATE): DosNode =>
      folder(
        g.id,
        async () => {
          const nodes = (g.files ?? []).map((f) => file(f, 0, { date, read: async () => (await this.catalogFiles(g)).get(f) ?? new Uint8Array() }));
          // Sizes come from the files themselves, loaded when the folder is opened.
          const files = await this.catalogFiles(g);
          for (const n of nodes) n.size = files.get(n.name.toLowerCase())?.length ?? 0;
          return nodes;
        },
        date,
      );

    /** A folder for each Starter (the Sample Disk's, or the Sample CD's D:\SAMPLES), holding its files as the transfer left a game. */
    const starterFolders = (list: readonly SampleFolder[]): DosNode[] =>
      list.map(({ dir, entry: g }) =>
        folder(
          dir,
          async () => {
            const own = gameDownloadNodes(g, DOS_DATE, {
              kind: 'game',
              title: g.title,
              gam: g.gam!,
              files: () => this.catalogFiles(g),
              saveId: `game:${g.id}`,
            });
            const files = (await gameFolder(g).list!()).filter((n) => !own.some((o) => o.name === n.name));
            return [...own, ...files];
          },
          DOS_DATE,
        ),
      );

    this.fs.addDrive({
      letter: 'A',
      label: '',
      free: 0,
      root: async () => {
        const d = this.inserted;
        if (!d || d.disk.kind === 'blank') return null;
        // the Sample Disk: a folder for each Starter, holding its files as the transfer left a game
        if (d.disk.folders) return starterFolders(d.disk.folders);
        const nodes = d.files.entries().map(([n, b]) => file(n, b.length, { read: async () => b }));
        if (d.disk.gam) {
          const exe = d.disk.gam.replace(/\.gam$/i, '.exe');
          nodes.unshift(
            file(exe, 160_598, {
              run: {
                kind: 'game',
                title: d.disk.title,
                gam: d.disk.gam,
                files: async () => new Map(d.files.entries()),
                diskId: d.disk.id,
                saveId: d.disk.id.startsWith('cd:') ? `game:${d.disk.id.slice(3)}` : undefined,
                projectId: d.disk.projectId,
              },
            }),
          );
        }
        return nodes;
      },
    });

    this.fs.addDrive({
      letter: 'C',
      label: 'GAMEMAKER',
      free: 48_234_496,
      // waits for what the BBS put on C: before this visit (kept in the browser)
      root: () =>
        this.downloads.ready.then(() => [
          liveFolder('DOS', async () =>
            ['COMMAND.COM', 'HIMEM.SYS', 'EMM386.EXE', 'MSCDEX.EXE', 'DOSKEY.COM', 'MOUSE.COM', 'MEM.EXE', 'EDIT.COM']
              .map((n) => file(n, 20_000 + n.length * 1357))
              .concat(
                file('BACKUP.EXE', 36_802, { run: { kind: 'backup' } }),
                file('HEXEDIT.EXE', 41_216, { run: { kind: 'hexedit' } }),
                file('ACHIEVE.EXE', 22_418, { run: { kind: 'achieve' } }),
                file('OFFLINE.EXE', 18_944, { run: { kind: 'offline' } }),
                file('ROOMFIX.EXE', 16_208, { run: { kind: 'roomfix' } }),
                file('FLAGS.EXE', 24_576, { run: { kind: 'flags' } }),
                ...(await flagsBakNodes()),
              ),
          ),
          folder('CDROM', () => [file('CDROM.SYS', 18_432)]),
          liveFolder('GM', () => this.gmFolder(true)),
          folder('COMM', () => [
            file('TERMINAL.EXE', 211_340, { run: { kind: 'terminal' } }),
            file('VPIC.EXE', 77_221, { run: { kind: 'vpic' } }),
            file('SCOOT.EXE', 48_640, { run: { kind: 'scoot' } }),
            textFile(
              'PHONE.LST',
              'THE -= S A N D B O X =- BBS  1-412-555-SAND  14400 N81  Renegade\nTHE SOFA                     1-412-555-SOFA  14400 N81  Major BBS, 8 lines\nMRS. NOVAK NEXT DOOR         1-412-555-0156  45.45 TDD  TTY (Baudot)\n',
            ),
            textFile('TTYINFO.TXT', TTY_INFO.join('\n') + '\n'),
          ]),
          liveFolder('DOWNLOAD', async () => {
            const cat = await this.catalog();
            const dl = this.downloads;
            await deskFilesReady(); // which games GMCRACK cracked
            const games = dl.list().flatMap((id) => {
              const g = cat.find((c) => c.id === id);
              if (!g) return [];
              const date = dl.date(id) ?? DOS_DATE;
              // DEL takes files out one by one; RD removes the emptied folder (and the download)
              const gone = (n: DosNode) => {
                n.remove = () => dl.deleteFile(id, n.name);
                return !dl.isDeleted(id, n.name);
              };
              const node = liveFolder(
                dosDir(g),
                async () => {
                  // the .EXE (or GMCRACK's patched one and the .BAK), CONFIG.BAT and the rest, and FILE_ID.DIZ
                  const own = gameDownloadNodes(g, date, {
                    kind: 'game',
                    title: g.title,
                    gam: g.gam!,
                    files: () => this.catalogFiles(g),
                    notice: g.notice,
                    saveId: `game:${g.id}`,
                  });
                  // one of each name (a CD game brought its own FILE_ID.DIZ; the BBS's ZIP wrote over it)
                  const files = (await gameFolder(g, date).list!()).filter((n) => !own.some((o) => o.name === n.name));
                  return [...own, ...files].filter(gone);
                },
                date,
              );
              node.remove = () => dl.remove(id);
              return [node];
            });
            // and the BBS's Warez area (GMCRACK, SAVEHACK, GM30)
            return [...games, ...utilityFolders(dl, liveFolder)];
          }),
          // pictures from the BBS's GIF Gallery; the folder is made with the first one
          ...(this.downloads.hasDir('IMAGES') || bbsGifs.some((f) => this.downloads.has(f.name))
            ? [
                Object.assign(
                  liveFolder(
                    'IMAGES',
                    async () => [
                      ...bbsGifs
                        .filter((f) => this.downloads.has(f.name))
                        .map((f) =>
                          file(f.name, f.bytes, {
                            date: this.downloads.date(f.name) ?? DOS_DATE,
                            read: () => fetch(`./bbs/${f.name}`).then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : new Uint8Array())),
                            remove: () => this.downloads.remove(f.name),
                          }),
                        ),
                      ...(await imagesDiz(this.downloads)), // the newest picture's FILE_ID.DIZ
                    ],
                    this.downloads.dirDate('IMAGES'),
                  ),
                  { remove: () => this.downloads.setDir('IMAGES', false) },
                ),
              ]
            : []),
          textFile('AUTOEXEC.BAT', AUTOEXEC.join('\n') + '\n'),
          textFile('CONFIG.SYS', CONFIG_SYS.join('\n') + '\n'),
          file('COMMAND.COM', 54_645),
        ]),
    });

    this.fs.addDrive({
      letter: 'D',
      label: 'GAMEMAKER_3',
      free: 0,
      root: async () => {
        if (!this.cdIn) return null;
        const cat = await this.catalog();
        return [
          folder('GM', () => this.gmFolder(false)),
          folder('SAMPLES', () => starterFolders(sampleFolders(cat))),
          folder('GAMEWARE', () => cat.filter((g) => g.kind === 'gameware').map((g) => gameFolder(g))),
          file('INSTALL.EXE', 61_421, { run: { kind: 'install' } }),
          textFile(
            'README.TXT',
            [
              'GAME-MAKER: SANDBOX EDITION 3.00  -  THE SAMPLE CD',
              'Based on Game-Maker 3.00 by Recreational Software Designs, 1994',
              '',
              '  GM         Game-Maker, as shipped (already installed in C:\\GM;',
              '             type GM to start it)',
              '  SAMPLES    the Starters: small games, one idea each, one',
              '             folder apiece (FIRSTSTP is the place to begin)',
              '  GAMEWARE   games to play, from RSD and friends',
              '',
              'Open a sample in Game-Maker to play it or change it. The CD',
              "can't be written to; copies of a sample go to C:\\GM.",
              '',
              'Sandbox Software',
              '',
            ].join('\n'),
          ),
        ];
      },
    });
  }

  protected gmIndexList(): Promise<GmInstallEntry[]> {
    return (this.gmIndex ??= fetch('./gm/index.json')
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []));
  }

  /** The game folders in C:\GM: installed with Game-Maker, plus yours. */
  async hdGames(): Promise<HdGame[]> {
    const index = await this.gmIndexList();
    // the lean list (games/catalog.json): a folder needs a game's id, title and .gam, and loading it asks for its own file list
    return hardDiskGames(
      await loadLeanGameList().catch(() => []),
      index.filter((e) => e.dir).map((e) => e.name),
    );
  }

  /** C:\GM (hard disk, with your games and changes) or D:\GM (the CD, as shipped). */
  protected async gmFolder(hardDisk: boolean): Promise<DosNode[]> {
    const index = await this.gmIndexList();
    const programs = index
      .filter((e) => !e.dir)
      .map((e) => {
        const text = /\.(hlp|txt|bat)$/i.test(e.name);
        return file(e.name, e.size, { run: gmProgramRef(e.name), read: text ? async () => (await this.gmFile(e.name)) ?? new Uint8Array() : undefined });
      });
    const games = hardDisk ? await this.hdGames() : (await this.hdGames()).filter((g) => g.source === 'installed');
    // your games and changed installed ones are dated when last saved
    const folders = games.map((g) => {
      const date = hardDisk && g.updated ? deskDate(g.updated) : DOS_DATE;
      return liveFolder(
        g.dir,
        async () => {
          const files = hardDisk ? await hdFiles(g) : new GameFiles(await this.catalogFiles(g.catalog!));
          return files.entries().map(([n, b]) => file(n, b.length, { date, read: async () => b }));
        },
        date,
      );
    });
    // CHK.EXE's PLAYGAME.REG, made when Game-Maker was registered on this PC
    return [...folders, ...programs, ...(hardDisk ? await playgameReg() : [])];
  }

  protected catalogFileCache = new Map<string, Promise<Map<string, Uint8Array>>>();
  protected catalogFiles(g: CatalogEntry): Promise<Map<string, Uint8Array>> {
    let p = this.catalogFileCache.get(g.id);
    if (!p) {
      p = loadHostedGame(g).then((f) => new Map(f.entries()));
      this.catalogFileCache.set(g.id, p);
    }
    return p;
  }

  catalog(): Promise<CatalogEntry[]> {
    // not kept here: loadCatalog keeps it, and forgets it when a secret game is revealed or hidden again
    return loadCatalog().catch(() => []);
  }

  gmFile(name: string): Promise<Uint8Array | undefined> {
    const key = name.toLowerCase();
    let p = this.gmFiles.get(key);
    if (!p) {
      p = fetch(`./gm/${key}`)
        .then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : undefined))
        .catch(() => undefined);
      this.gmFiles.set(key, p);
    }
    return p;
  }

  // ---- programs -----------------------------------------------------------------------
}
