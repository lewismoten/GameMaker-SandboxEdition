// The 90s PC on the desk: boots to a DOS prompt, runs the DOS-look Game-Maker, the BBS
// terminal and games, with drive A: (floppy), C: (hard disk) and D: (the CD).
//
// This file is the power switch and running programs (DOS commands, Game-Maker's designers,
// games); the drives and game folders are in computer/drives.ts and computer/folders.ts.
import { attr, COLS, ROWS } from './text/textScreen';
import type { ProgramLocation } from './dos/shell';
import { biosId } from './biosId';
import { type ProgramRef } from './dos/vfs';
import { hasOkMsg, MENU_REFUSAL } from './dos/okMsg';
import { swapsDisks } from './diskSwap';
import { ProgramAborted } from './text/textInput';
import type { OpenDesigner } from './host';
import { errorBox, askText } from './text/textUi';
import type { PlayerHandle } from '../player/player';
import { deskJoystick } from '../input/deskJoystick';
import { GameFiles } from '../project/files';
import { loadProject, loadSaveData } from '../project/storage';
import { Project } from '../editor/core/project';
import { kindOf } from '../editor/core/project';
import { Vga } from '../vga/shared/vga';
import { PictureScreen } from './view/picture';
import { cutPcSound, pcOutput } from './computer/pcAudio';
import { audioContext, unlock } from '@lewismoten/gamemaker-sandbox-engine/audio/context';
import { h, clear } from '../editor/core/ui';
import { AUTOEXEC } from './computer/setup';
import { mouseDriverLine } from './computer/mouseDriver';
import { soundBlaster } from './computer/soundBlaster';
import { ComputerFolders } from './computer/folders';
import { clearEnergySnore, drawEnergySnore } from './energySnore';
import { deskProgram, playAchievements, unlockAchievement } from '../achievements';
import { playSaves } from '../achievements/playSaves';

/** How long the BIOS screen with its logo stays up, in a quick boot too. */
const POST_HOLD_MS = 2500;

export class Computer extends ComputerFolders {
  private readonly resetLifetime = new AbortController();

  override dispose(): void {
    this.resetLifetime.abort();
    super.dispose();
  }

  async powerOn(): Promise<void> {
    if (this.powered) return;
    this.powered = true;
    unlockAchievement('desk-power');
    this.unlockAudio();
    this.setMode('text');
    const s = this.screen;
    s.resetPalette();
    s.clear(attr(7, 0));
    s.cursorVisible = false;
    const turbo = this.turbo();
    // a quick boot (the DOS page, on its way to Game-Maker) says the same in a quarter of the time
    const pause = (ms: number) => sleep(this.opts.quickBoot ? ms / 4 : ms);
    // a drive read as the PC starts (its light, and on the desk its sound), as long as a quick boot's pauses
    const reads = (drive: string, ms: number) => this.opts.onDriveAccess?.(drive, this.opts.quickBoot ? ms / 4 : ms);
    s.print(`AwkWard Modular BIOS v4.20  (C) 1993 AwkWard Software\n${this.opts.cpuName?.() ?? '486DX2-66'}${turbo ? ' Turbo' : ' (Turbo off)'}\n\n`);
    const postStart = Date.now();
    drawEnergySnore(s);
    // the BIOS ID string along the bottom, as POST screens had (its board code is the build's commit)
    s.write(0, ROWS - 1, attr(7, 0), biosId());
    for (let k = 0; k <= 4096; k += 256) {
      s.cursorX = 0;
      s.print(`Memory Test: ${String(k).padStart(5)}K${k === 4096 ? ' OK' : ''}`);
      await pause(30);
      if (!this.powered) return; // switched off while booting
    }
    // the floppy seek test: drive A:'s light, its motor and its head stepping out and back
    reads('A', 1100);
    await pause(1000);
    if (!this.powered) return;
    this.postBeep(); // one short beep: the power-on self test passed
    // the boot: A: is tried for a disk first, then the hard disk
    reads('A', 450);
    await pause(450);
    if (!this.powered) return;
    reads('C', 500);
    s.print('\n\nStarting MS-DOS...\n\n');
    await pause(500);
    if (!this.powered) return;
    // the logo needs time to be seen: the POST screen stays up about 2.5 s even on a quick boot
    await sleep(Math.max(0, POST_HOLD_MS - (Date.now() - postStart)));
    if (!this.powered) return;
    clearEnergySnore(s);
    s.fill(0, ROWS - 1, COLS - 1, ROWS - 1, attr(7, 0));
    // CONFIG.SYS
    reads('C', 300);
    s.print('HIMEM is testing extended memory...');
    await pause(turbo ? 350 : 1100);
    if (!this.powered) return;
    s.print('done.\n');
    await pause(150);
    if (!this.powered) return;
    reads('C', 250);
    s.print('EMM386 successfully installed.\n  Available Upper Memory     :  91 KB\n\n');
    await pause(250);
    if (!this.powered) return;
    reads('C', 250);
    s.print('  ATAPI CD-ROM Device Driver  Version 2.14\n');
    // the driver tests the drive: its light, the laser sled and the motor spinning up
    reads('D', 1500);
    await pause(turbo ? 1200 : 1600);
    if (!this.powered) return;
    s.print('  Drive 0: CD-ROM 2X (MSCD001)\n\n');
    await pause(200);
    if (!this.powered) return;
    // AUTOEXEC.BAT
    for (const l of AUTOEXEC.slice(1)) {
      if (l.startsWith('LH ')) {
        // a program loaded from the hard disk (PROMPT, PATH and SET are DOS's own)
        reads('C', 200);
        await pause(150);
        if (!this.powered) return;
      }
      if (l.includes('MSCDEX')) {
        reads('D', 600);
        s.print('MSCDEX Version 2.23\n        Drive D: = Driver MSCD001 unit 0\n');
        await pause(300);
        if (!this.powered) return;
      } else if (l.includes('DOSKEY')) s.print('DOSKEY installed.\n');
      else if (l.includes('MOUSE')) s.print(document.documentElement.classList.contains('tour-on') ? 'Mouse driver installed\n' : mouseDriverLine());
    }
    s.print('\nType HELP for commands, GM to start Game-Maker, TERMINAL to call the BBS.\n\n');
    s.cursorVisible = true;
    // (switched off at the prompt, the line being typed is abandoned: ProgramAborted)
    void this.shell.loop().catch(() => undefined);
  }

  /**
   * The power switch, off: every sound the PC is making stops this instant (its own line is
   * cut, a game's sound engine with the game), and whatever was running is stopped where it
   * is. The desk then disposes of this PC (dispose) and makes a new one to switch on.
   */
  powerOff(): void {
    this.powered = false;
    cutPcSound();
    this.player?.stop();
    this.player = undefined;
    this.keys.abort();
    this.vgaScreen?.abort();
    this.picture?.destroy();
    this.closeEditor?.();
    this.shell.stop();
  }

  /**
   * The reset button: whatever is running stops, as at power-off, but the screen stays lit and
   * the PC boots again from the BIOS, at C:\ with its disks still in.
   */
  async reset(): Promise<void> {
    if (!this.powered) return;
    this.powerOff();
    await sleep(300);
    if (this.resetLifetime.signal.aborted) return;
    this.keys.resume();
    this.shell.reset();
    await this.powerOn();
  }

  /** The BIOS's single beep through the PC speaker: a short square wave. */
  protected postBeep(): void {
    const ctx = this.audioCtx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = 1046;
    const t = ctx.currentTime + 0.02;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.005);
    g.gain.setValueAtTime(0.06, t + 0.2);
    g.gain.linearRampToValueAtTime(0, t + 0.21);
    o.connect(g).connect(pcOutput(ctx));
    o.start(t);
    o.stop(t + 0.22);
  }

  unlockAudio(): void {
    try {
      this.audioCtx ??= audioContext();
      unlock();
    } catch {
      /* no audio */
    }
  }

  audio(): AudioContext | undefined {
    return this.audioCtx;
  }

  turbo(): boolean {
    return this.opts.turbo?.() ?? !this.opts.speed.slowPc;
  }

  /** Types a command at the prompt, as if on the keyboard. */
  typeCommand(cmd: string, focus = true): boolean {
    if (!this.powered || this.busy) return false;
    if (focus) this.focus();
    this.keys.type(`${cmd}\n`);
    return true;
  }

  // ---- drives -------------------------------------------------------------------------

  async run(ref: ProgramRef, _args: string[], at: ProgramLocation): Promise<void> {
    this.busy = true;
    this.program = ref.kind;
    this.opts.onProgram?.({ kind: ref.kind, drive: this.shell.drive });
    deskProgram(ref.kind);
    try {
      switch (ref.kind) {
        case 'gm':
          this.opts.onDriveAccess?.(this.shell.drive);
          // Game-Maker and its designers, the BBS: each loads when first run (see gm.ts)
          await (await import('./gm')).runGameMaker(this, 'main', _args);
          break;
        case 'menu':
          // MENU.C:38: without OKMSG and a third word it only says so, in place, and quits
          if (!hasOkMsg(_args, 3)) {
            this.screen.write(MENU_REFUSAL.x, MENU_REFUSAL.y, attr(MENU_REFUSAL.color, 0), MENU_REFUSAL.text);
            break;
          }
          this.opts.onDriveAccess?.(this.shell.drive);
          await (await import('./gm')).runGameMaker(this, 'menu', _args);
          break;
        case 'playgame':
          this.screen.gameMakerColors();
          await (await import('./gm')).playgame(this);
          // PLAYGAME.C:596: RestorePal is set only without OKMSG, and GENC.C:82 then sets text mode
          // again on exit (which clears the screen); started by GM, it leaves the screen to GM
          if (!hasOkMsg(_args, 2)) {
            this.screen.resetPalette();
            this.screen.clear();
          }
          break;
        case 'image': {
          // IMAGE.C:99 is the same test as PLAYGAME's
          const loaded = await import('../vga/image').catch(() => undefined);
          if (!loaded?.program) {
            this.screen.print("Can't load IMAGE.EXE (offline?).\n");
            break;
          }
          this.screen.gameMakerColors();
          this.screen.clear(attr(7, 0));
          await loaded.program.run(this);
          if (!hasOkMsg(_args, 2)) {
            this.screen.resetPalette();
            this.screen.clear();
          }
          break;
        }
        case 'designer':
          // a designer typed at the prompt, on its own: Main/Quit ends back here (gm.ts runDesigner)
          this.opts.onDriveAccess?.(this.shell.drive);
          await (await import('./gm')).runDesigner(this, ref.exe, _args);
          break;
        case 'utility':
          await (await import('./gm')).runUtility(this, _args);
          break;
        case 'xferplay':
          await (await import('./gm')).xferplay(this, at);
          break;
        case 'terminal':
          await (await import('./bbs/bbs')).runTerminal(this, _args);
          break;
        case 'scoot':
          await (await import('../courier/scootExe')).runScootExe(this);
          break;
        case 'vpic':
          await (await import('./view/vpic')).runVpic(this, _args);
          break;
        case 'install':
          // GM30\INSTALL.EXE from the BBS's Warez area has an installer of its own
          if (ref.from === 'warez') {
            await (await import('./hacks/gm30Install')).runWarezInstall(this);
            break;
          }
          this.screen.print('Game-Maker SE 3.00 is already installed in C:\\GM.\nType GM to start it.\n');
          break;
        case 'game': {
          this.opts.onDriveAccess?.(ref.diskId ? 'A' : this.shell.drive);
          const files = new GameFiles(await ref.files());
          // a catalog game keeps its saves and high scores where the play page does
          if (ref.saveId) for (const [name, bytes] of Object.entries(await loadSaveData(ref.saveId))) files.set(name, bytes);
          // GMCRACK's intro first; whatever goes wrong with it, the game still plays
          if (ref.cracked)
            await import('./hacks/cracktro')
              .then((m) => m.cracktro(this, ref.title, ref.cracked!))
              .catch((e) => {
                if (e instanceof ProgramAborted) throw e;
                console.warn('cracktro', e);
              });
          await this.playGame(files, ref.gam, ref.title, ref.notice, ref.saveId, undefined, ref.projectId, /^config/i.test(_args[0] ?? ''));
          break;
        }
        case 'gmcrack':
          await (await import('./hacks/gmcrack')).runGmCrack(this, _args);
          break;
        case 'savehack':
          await (await import('./hacks/saveHack')).runSaveHack(this);
          break;
        case 'playhack':
          await (await import('./hacks/playHack')).runPlayHack(this);
          break;
        case 'fastplay':
          await (await import('./hacks/fastPlay')).runFastPlay(this, _args);
          break;
        case 'reggie':
          await (await import('./hacks/reggie')).runReggie(this, _args);
          break;
        case 'backup':
          await (await import('./hacks/backupExe')).runBackup(this, _args);
          break;
        case 'hexedit':
          await (await import('./hexedit/hexEdit')).runHexEdit(this, _args);
          break;
        case 'egg':
          await (await import('../eggs/eggExe')).runEggExe(this);
          break;
        case 'achieve':
          await (await import('../achievements/achieveExe')).runAchieveExe(this);
          break;
        case 'offline':
          await (await import('../offline/offlineExe')).runOfflineExe(this);
          break;
        case 'roomfix':
          await (await import('./hacks/roomFix')).runRoomFix(this, _args);
          break;
        case 'flags':
          await (await import('./hacks/flags')).runFlags(this, _args);
          break;
        case 'batch':
          for (const l of ref.lines ?? []) await this.shell.execute(l);
          break;
      }
    } catch (e) {
      // stopped from outside (stopProgram): back to the prompt
      if (!(e instanceof ProgramAborted)) throw e;
      this.vgaScreen?.destroy();
      this.vgaScreen = undefined;
      clear(this.layer);
      this.keys.enabled = true;
      this.screen.clear();
    } finally {
      if (this.picture) this.leavePictureMode();
      this.busy = false;
      this.program = undefined;
      this.designer = undefined;
      this.opts.onProgram?.(undefined);
      this.keys.resume();
      this.screen.resetPalette();
      this.setMode('text');
    }
  }

  /** The game playing on the monitor, if any. */
  private player?: PlayerHandle;
  /** The program running (Computer.run), if any. */
  private program?: ProgramRef['kind'];
  /** Closes the web-style designer on the monitor, if one is open. */
  private closeEditor?: () => void;
  designer?: OpenDesigner;

  /** A disk can go in or out of drive A: without quitting what is running (retro/diskSwap.ts). */
  get diskSwappable(): boolean {
    return this.busy && !this.player && swapsDisks(this.program);
  }

  /** Game-Maker (or one of its designers) is running. */
  get inGameMaker(): boolean {
    return this.program === 'gm' || this.program === 'menu' || this.program === 'designer' || this.program === 'utility';
  }

  /**
   * Stops Game-Maker wherever it is, as if you'd quit every menu: no questions asked, so
   * save first (see designer). False if something else is running.
   */
  async stopProgram(): Promise<boolean> {
    if (!this.busy) return true;
    if (await this.stopGame()) return true;
    if (!this.inGameMaker) return false;
    this.keys.abort();
    this.vgaScreen?.abort();
    this.closeEditor?.();
    for (let i = 0; this.busy && i < 150; i++) await sleep(20);
    return !this.busy;
  }

  /**
   * Stops whatever is running, the BBS terminal and the utilities too, back to the DOS prompt
   * (as if you'd pressed Ctrl+Break till it gave up). Ask about a designer's unsaved work first
   * (leaveProgram.ts). False if it didn't stop.
   */
  async stopAnyProgram(): Promise<boolean> {
    if (!this.busy) return true;
    if (await this.stopGame()) return true;
    this.keys.abort();
    this.vgaScreen?.abort();
    this.closeEditor?.();
    for (let i = 0; this.busy && i < 150; i++) await sleep(20);
    return !this.busy;
  }

  /**
   * Stops the game that is playing, as if you'd quit it, and waits for the DOS prompt.
   * False if no game was playing (Game-Maker, the terminal or an editor may be).
   */
  async stopGame(): Promise<boolean> {
    const p = this.player;
    if (!p) return false;
    p.stop();
    await p.done;
    for (let i = 0; this.busy && i < 100; i++) await sleep(20);
    return !this.busy;
  }

  /** A game is playing on the monitor. */
  get gamePlaying(): boolean {
    return !!this.player;
  }

  /** Changes the running game's sound card without replacing its player or session. */
  setSoundCard(on: boolean): void {
    this.unlockAudio();
    this.player?.machine.audio.setSoundCard(on);
  }

  playGame(
    files: GameFiles,
    gam: string,
    title: string,
    notice?: string,
    saveId?: string,
    gmHelp?: Uint8Array,
    projectId?: string,
    configure?: boolean,
  ): Promise<void> {
    this.unlockAudio();
    this.keys.enabled = false;
    this.setMode('game');
    const host = h('div', { class: 'crt-game' });
    clear(this.layer, host);
    this.opts.onGame?.({ files, gam, title, saveId });
    // the game player (the engine) loads with the first game played (the desk fetches it ahead)
    return new Promise<void>((resolve) => {
      // a game of yours plays with its DOS player choices (PLAYHACK, the editor's panel), a catalog
      // game with its own (an original game's player.json); Game-Maker's PLAYGAME (gmHelp) has none
      const catalogId = saveId?.startsWith('game:') ? saveId.slice('game:'.length) : undefined;
      const patches = gmHelp
        ? Promise.resolve(undefined)
        : projectId
          ? import('../dosPlayer/projectPatches').then((m) => m.loadProjectPatches(projectId))
          : catalogId
            ? import('../dosPlayer/catalogPatches').then((m) => m.catalogPatchesById(catalogId))
            : Promise.resolve(undefined);
      // the achievements' hooks, and the scene the game is on passed on to the host
      const achieve = playAchievements(saveId, this.opts.view ?? 'desk');
      const onSession: typeof achieve.onSession = (s) => {
        achieve.onSession?.(s);
        const previous = s.onScene;
        s.onScene = (n) => {
          previous?.(n);
          this.opts.onScene?.(n, s.rec.playing);
        };
      };
      const mount = () =>
        void Promise.all([import('../player/player'), patches, import('@lewismoten/gamemaker-sandbox-engine/audio/engine')]).then(
          ([{ mountPlayer }, player, { AudioEngine }]) => {
            const audio = new AudioEngine();
            audio.setSoundCard(soundBlaster());
            this.player = mountPlayer(host, files, gam, {
              title,
              notice,
              configure,
              dosSetup: true, // PLAYGAME's own Configure screen (player/dosConfig/), not the web dialog
              hardwareId: projectId ? `project:${projectId}` : saveId,
              player,
              autoStart: true,
              noKeysButton: true,
              exactPixels: true, // the monitor's size is never a whole multiple of 320x200
              speed: this.opts.speed,
              gmHelp,
              // the game port: the desk's game pad (when the desk has one) and any real gamepad
              joystick: deskJoystick,
              // The desk opts into live card control; DOS-compatible startup-only detection stays available to other hosts.
              audio,
              onQuit: () => false, // back to DOS
              ...playSaves(saveId, gam),
              saveId,
              ...achieve,
              onSession,
              onExit: () => {
                this.player = undefined;
                this.opts.onGame?.(undefined);
                clear(this.layer);
                this.keys.enabled = true;
                this.keys.clear();
                resolve();
              },
            });
          },
        );
      mount();
    });
  }

  openEditor(project: Project, fileName: string, program: string): Promise<void> {
    this.setMode('gfx');
    this.keys.enabled = false;
    return new Promise<void>((resolve) => {
      let cleanup: void | (() => void);
      const close = () => {
        this.closeEditor = undefined;
        if (typeof cleanup === 'function') cleanup();
        window.removeEventListener('keydown', onKey, true);
        clear(this.layer);
        this.keys.enabled = true;
        this.keys.clear();
        this.setMode('text');
        resolve();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement)) {
          e.preventDefault();
          close();
        }
      };
      window.addEventListener('keydown', onKey, true);
      this.closeEditor = close;
      const body = h('div', { class: 'vga-body' });
      clear(
        this.layer,
        h(
          'div',
          { class: 'vga-editor' },
          h(
            'div',
            { class: 'vga-titlebar' },
            h('span', null, `${program}  ·  ${fileName.toUpperCase()}`),
            h('span', { class: 'spacer' }),
            h(
              'button',
              {
                onclick: () => this.openModern(project.id, fileName),
                title: 'Open this file in today’s web editor',
              },
              '⤢ Today’s web',
            ),
            h('button', { onclick: close }, 'Quit (Esc)'),
          ),
          body,
        ),
      );
      // The editors are their own download, fetched the first time the PC opens one.
      void import('../editor/editors/registry')
        .then(({ loadEditor }) => loadEditor(kindOf(fileName)))
        .then((editor) => {
          if (!body.isConnected) return;
          cleanup = editor(body, project, fileName);
        });
    });
  }

  /** Switches the monitor to VGA mode 13h (clearing video memory, as setting the mode did). */
  graphMode(): Vga {
    this.keys.enabled = false;
    if (this.vgaScreen) this.vgaScreen.mem.fill(0);
    else {
      const holder = h('div', { class: 'crt-vga' });
      clear(this.layer, holder);
      this.vgaScreen = new Vga(holder);
    }
    this.setMode('vga');
    this.vgaScreen.canvas.focus();
    return this.vgaScreen;
  }

  /** Back to 80x25 text mode: a blank screen in Game-Maker's text colors. */
  textMode(): void {
    this.vgaScreen?.destroy();
    this.vgaScreen = undefined;
    clear(this.layer);
    this.screen.gameMakerColors();
    this.screen.clear(attr(7, 0));
    this.keys.enabled = true;
    this.keys.clear();
    this.setMode('text');
  }

  private picture?: PictureScreen;

  /** A 256-color graphics mode for a picture (the BBS's GIF viewer, VPIC). */
  pictureMode(width: number, height: number): PictureScreen {
    this.keys.enabled = false;
    const holder = h('div', { class: 'crt-vga' });
    clear(this.layer, holder);
    this.picture = new PictureScreen(holder, width, height);
    this.setMode('vga');
    this.picture.canvas.focus();
    return this.picture;
  }

  /** Back to text mode from a picture, the text screen as it was left. */
  leavePictureMode(): void {
    this.picture?.destroy();
    this.picture = undefined;
    clear(this.layer);
    this.keys.enabled = true;
    this.keys.clear();
    this.setMode('text');
  }

  openModern(projectId: string, fileName?: string): void {
    if (this.opts.openModern) return this.opts.openModern(projectId, fileName);
    // no host to switch interfaces: today's web, on the site's own page
    location.assign(`./#/p/${projectId}${fileName ? `/${encodeURIComponent(fileName)}` : ''}`);
  }

  /** Makes the disk in A: editable, formatting blank disks and copying originals. */
  async writableProject(freshCopy = false): Promise<Project | undefined> {
    const d = this.inserted;
    if (!d) {
      if (this.quiet) return undefined;
      await errorBox(this, 'Drive A: is empty.', 'Choose a disk from the disk box.  (C)ontinue');
      return undefined;
    }
    if (d.disk.kind === 'blank') {
      if (this.quiet) return undefined;
      const r = await errorBox(this, 'The disk in drive A: is not formatted.', '(F)ormat it for a new game   (E)xit');
      if (r !== 'F' && r !== 'Enter') return undefined;
      const name = (await askText(this, 'Name of your new game:', 19, 'My Game'))?.trim();
      if (!name) return undefined;
      const project = Project.create(name);
      await project.saveNow();
      await this.swapInProject(project);
      return project;
    }
    if (d.disk.folders) {
      if (!this.quiet) await errorBox(this, 'Choose a game folder first (such as FIRSTSTP\\).', 'The Sample Disk has one folder for each game.  (C)ontinue');
      return undefined;
    }
    if (d.disk.writeProtected)
      return this.copyToHardDisk(d.disk.title, d.files, d.disk.gam, d.disk.catalog?.id, `${d.disk.title}: the disk is write-protected.`, freshCopy);
    const stored = d.disk.projectId ? await loadProject(d.disk.projectId) : undefined;
    if (!stored) return undefined;
    const project = Project.fromFiles(stored.files, stored.record.name, d.disk.projectId);
    project.gam = stored.record.gam;
    d.files = project.files;
    return project;
  }

  // ---- game folders -----------------------------------------------------------------
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
