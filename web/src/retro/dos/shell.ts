// COMMAND.COM for the retro PC: the C:\> prompt, built-in commands, and running
// programs found in the current folder or on the PATH. This is the port's own stand-in
// for MS-DOS, not a port of Game-Maker code; it imitates DOS 6.22 messages.
import type { TextScreen } from '../text/textScreen';
import { readLine, readSubmittedLine, type TextKeys } from '../text/textInput';
import { commas, deskDate, dirLine, dirWide, dosMatch, resolvePath, splitName, type DosNode, type FileSystem, type ProgramRef } from './vfs';
import { toCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { deskNow, dosDate, dosTime, parseDosDate, parseDosTime, resetDeskClock, setDeskClock } from './deskClock';
import { DOS_TIME_EVENT } from './dosTimeEvent';
import { unlockAchievement } from '../../achievements';
import { runBatch, type BatchHost } from './batch';
import { isBreak } from '../text/textInput';
import { BackupReadError } from '../hacks/flagsBackupStore';

export interface ProgramLocation {
  drive: string;
  parts: string[];
  name: string;
}

interface ShellHost {
  screen: TextScreen;
  onNotice?: (message: string) => void;
  keys: TextKeys;
  fs: FileSystem;
  /** Runs a program; the shell waits until it returns. */
  run(ref: ProgramRef, args: string[], at: ProgramLocation, fromTour?: boolean): Promise<void>;
  /** MD: returns an error message, or undefined when the folder was made. */
  makeDir?(drive: string, parts: string[]): Promise<string | undefined>;
}

// The fixed search path, and the extensions a program may have.
const PATH = ['C:\\DOS', 'C:\\GM', 'C:\\COMM'];
const EXTS = ['COM', 'EXE', 'BAT'];

export class Shell {
  drive = 'C';
  // Like DOS, each drive remembers its own current folder (path parts below the root).
  private cwd = new Map<string, string[]>();
  private history: string[] = [];
  private host: ShellHost;
  private stopped = false;

  constructor(host: ShellHost) {
    this.host = host;
  }

  private get screen(): TextScreen {
    return this.host.screen;
  }

  cwdOf = (d: string): string[] => this.cwd.get(d) ?? [];

  get prompt(): string {
    return `${this.drive}:\\${this.cwdOf(this.drive).join('\\')}>`;
  }

  private out(text = ''): void {
    this.screen.print(toCp437(text) + '\n');
  }

  stop(): void {
    this.stopped = true;
  }

  /** As DOS starts: drive C:, every drive at its root. */
  reset(): void {
    this.drive = 'C';
    this.cwd.clear();
  }

  async loop(): Promise<void> {
    this.stopped = false;
    while (!this.stopped) {
      this.screen.cursorVisible = true;
      this.screen.print(this.prompt);
      const line = await readSubmittedLine(this.screen, this.host.keys, this.history);
      this.screen.print('\n');
      if (this.stopped) break;
      if (line?.text) await this.execute(line.text, line.fromTour);
      if (this.screen.cursorX !== 0) this.screen.print('\n');
      this.out();
    }
  }

  async execute(line: string, fromTour = false): Promise<void> {
    try {
      await this.executeCommand(line, fromTour);
    } catch (error) {
      if (!(error instanceof BackupReadError)) throw error;
      // Storage can be unavailable while looking up FLAGS.EXE, before the program runs.
      const message = 'Error reading FLAGS.BAK. Nothing was changed. Try again.';
      this.out(message);
      this.host.onNotice?.(message);
    }
  }

  private async executeCommand(line: string, fromTour: boolean): Promise<void> {
    const trimmed = line.trim();
    if (!trimmed) return;
    // "A:" alone switches drives.
    if (/^[A-Za-z]:$/.test(trimmed)) return this.changeDrive(trimmed[0].toUpperCase());
    // Built-ins may be followed directly by a path or switch: "CD..", "DIR/W", "CD\GM".
    const b = /^(dir|cd|chdir|md|mkdir|rd|rmdir|del|erase|cls|ver|vol|type|echo|mem|date|time|help|path|\?)(?=$|[\s.\\/])(.*)$/i.exec(trimmed);
    // Anything that is not a built-in is a program name; its arguments are the words after it.
    const cmd = b ? b[1].toUpperCase() : '';
    const rest = b ? b[2].trim() : trimmed.split(/\s+/).slice(1).join(' ');
    const args = rest ? rest.split(/\s+/) : [];
    switch (cmd) {
      case 'DIR':
        return this.dir(args);
      case 'CD':
      case 'CHDIR':
        return this.cd(rest);
      case 'MD':
      case 'MKDIR':
        return this.md(rest);
      case 'RD':
      case 'RMDIR':
        return this.rd(rest);
      case 'DEL':
      case 'ERASE':
        return this.del(args);
      case 'CLS':
        this.screen.clear();
        return;
      case 'VER':
        this.out('DOS Version 6.22');
        return;
      case 'VOL':
        return this.vol(this.drive);
      case 'TYPE':
        return this.type(rest);
      case 'ECHO':
        this.out(rest);
        return;
      case 'MEM':
        this.out('Memory Type        Total  =   Used  +   Free');
        this.out('----------------  -------   -------   -------');
        this.out('Conventional         640K       73K      567K');
        this.out('Extended (XMS)     3,072K      384K    2,688K');
        this.out();
        this.out('Largest executable program size        567K (580,112 bytes)');
        return;
      case 'DATE':
        return this.setClock('date', rest);
      case 'TIME':
        return this.setClock('time', rest);
      case 'HELP':
      case '?':
        return this.help();
      case 'PATH':
        this.out(`PATH=${PATH.join(';')}`);
        return;
    }
    // EGG.EXE answers from anywhere, though no folder lists it and HELP never mentions it
    if (/^(?:[a-z]:)?\\?egg(?:\.exe)?$/i.test(trimmed.split(/\s+/)[0])) {
      this.screen.cursorVisible = false;
      await this.host.run({ kind: 'egg' }, args, { drive: this.drive, parts: this.cwdOf(this.drive), name: 'EGG.EXE' }, fromTour);
      this.screen.cursorVisible = true;
      return;
    }
    // SPECIALS.EXE (the limited-time games' test utility, specials/specialsExe.ts) answers from anywhere too, unlisted like EGG.EXE
    if (/^(?:[a-z]:)?\\?specials(?:\.exe)?$/i.test(trimmed.split(/\s+/)[0])) {
      const { specialsCommand } = await import('../../specials/specialsExe');
      for (const line of specialsCommand(args)) this.out(line);
      return;
    }
    const prog = await this.findProgram(trimmed.split(/\s+/)[0]);
    if (!prog) {
      this.out('Bad command or file name');
      return;
    }
    if (prog.node.run?.kind === 'batch') return this.runBat(prog.node, trimmed.split(/\s+/)[0], args, fromTour);
    this.screen.cursorVisible = false;
    await this.host.run(prog.node.run!, args, { ...prog.at, name: prog.node.name }, fromTour);
    this.screen.cursorVisible = true;
  }

  private async batText(node: DosNode): Promise<string> {
    if (node.read) return Array.from(await node.read(), (b) => String.fromCharCode(b)).join('');
    return node.run?.kind === 'batch' ? (node.run.lines ?? []).join('\n') : '';
  }

  /** Runs a .BAT with the batch interpreter; its commands go back through execute. */
  private async runBat(node: DosNode, word: string, args: string[], fromTour: boolean): Promise<void> {
    const host: BatchHost = {
      out: (t) => this.out(t),
      print: (t) => this.screen.print(toCp437(t)),
      prompt: () => this.prompt,
      clear: () => this.screen.clear(),
      execute: (l) => this.execute(l, fromTour),
      exists: async (p) => {
        const { drive, parts } = resolvePath(p, this.drive, this.cwdOf);
        const name = parts.pop() ?? '';
        const list = await this.host.fs.listDir(drive, parts).catch(() => undefined);
        return !!(name ? list?.some((n) => dosMatch(name, n.name)) : list);
      },
      findBat: async (w) => {
        const f = await this.findProgram(w);
        return f?.node.run?.kind === 'batch' && /\.BAT$/i.test(f.node.name) ? this.batText(f.node) : undefined;
      },
      waitKey: async () => isBreak(await this.host.keys.next()),
      breakTyped: () => this.host.keys.takeBreak(),
      terminate: async () => {
        this.screen.print('^C\n');
        for (;;) {
          this.screen.print('Terminate batch job (Y/N)? ');
          const k = await this.host.keys.next();
          const yes = k.key.toLowerCase() === 'y';
          if (yes || k.key.toLowerCase() === 'n') {
            this.screen.print(`${yes ? 'Y' : 'N'}\n`);
            return yes;
          }
          this.screen.print('\n');
        }
      },
    };
    await runBatch(host, await this.batText(node), word, args);
  }

  private async changeDrive(d: string): Promise<void> {
    if (!this.host.fs.drives.has(d)) {
      this.out('Invalid drive specification');
      return;
    }
    const root = await this.host.fs.drives.get(d)!.root();
    // A null root is an empty drive (no disk), answered with DOS's critical error text.
    if (root === null) {
      this.out(`Not ready reading drive ${d}`);
      this.out('Abort, Retry, Fail?F');
      return;
    }
    this.drive = d;
  }

  private async vol(d: string): Promise<void> {
    const drv = this.host.fs.drives.get(d);
    this.out(` Volume in drive ${d} ${drv?.label ? `is ${drv.label}` : 'has no label'}`);
    this.out(` Volume Serial Number is 1994-0${d.charCodeAt(0) - 64}20`);
  }

  private async dir(args: string[]): Promise<void> {
    const wide = args.some((a) => /^\/W$/i.test(a));
    const pause = args.some((a) => /^\/P$/i.test(a));
    const target = args.find((a) => !a.startsWith('/')) ?? '';
    const { drive, parts } = resolvePath(target, this.drive, this.cwdOf);
    let pattern: RegExp | undefined;
    let list = await this.host.fs.listDir(drive, parts);
    // When the last part is not a folder but looks like a wildcard or file name, list its
    // parent folder filtered by it (* any run of characters, ? one character).
    if (list === undefined && parts.length && /[*?.]/.test(parts[parts.length - 1])) {
      // DIR *.GAM
      const glob = parts.pop()!;
      pattern = new RegExp(`^${glob.replace(/\./g, '\\.').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
      list = await this.host.fs.listDir(drive, parts);
    }
    if (list === null) {
      this.out(`Not ready reading drive ${drive}`);
      return;
    }
    if (list === undefined) {
      this.out('File not found');
      return;
    }
    const items = list.filter((n) => !pattern || pattern.test(n.name));
    await this.vol(drive);
    this.out(` Directory of ${drive}:\\${parts.join('\\')}`);
    this.out();
    const lines: string[] = [];
    // Folders below the root list the . and .. entries first.
    if (parts.length)
      lines.push(...['.', '..'].map((n) => (wide ? `[${n}]`.padEnd(16) : dirLine({ name: n, dir: true, size: 0, date: new Date(1994, 9, 20, 11, 42) }))));
    // DIR /W: names in five 16-column cells a line.
    if (wide) {
      const cells = [...lines.splice(0), ...items.map(dirWide)];
      for (let i = 0; i < cells.length; i += 5)
        lines.push(
          cells
            .slice(i, i + 5)
            .join('')
            .trimEnd(),
        );
    } else lines.push(...items.map(dirLine));
    let shown = 0;
    for (const l of lines) {
      this.out(l);
      if (pause && ++shown % 20 === 0) {
        this.out('Press any key to continue . . .');
        await this.host.keys.next();
      }
    }
    const files = items.filter((n) => !n.dir);
    const total = files.reduce((n, f) => n + f.size, 0);
    this.out(`${String(files.length).padStart(9)} file(s)${commas(total).padStart(15)} bytes`);
    this.out(`${' '.repeat(18)}${commas(this.host.fs.drives.get(drive)?.free ?? 0).padStart(15)} bytes free`);
  }

  private async cd(arg: string): Promise<void> {
    if (!arg) {
      this.out(`${this.drive}:\\${this.cwdOf(this.drive).join('\\')}`);
      return;
    }
    const { drive, parts } = resolvePath(arg, this.drive, this.cwdOf);
    const node = await this.host.fs.find(drive, parts);
    if (node === null) this.out(`Not ready reading drive ${drive}`);
    else if (!node?.dir) this.out('Invalid directory');
    else this.cwd.set(drive, parts);
  }

  private async md(arg: string): Promise<void> {
    if (!arg) {
      this.out('Required parameter missing');
      return;
    }
    const { drive, parts } = resolvePath(arg, this.drive, this.cwdOf);
    if (await this.host.fs.find(drive, parts)) {
      this.out('Directory already exists');
      return;
    }
    const err = this.host.makeDir ? await this.host.makeDir(drive, parts) : 'Unable to create directory';
    if (err) this.out(err);
  }

  /** DEL / ERASE: files matching a name or wildcard; a folder (or *.*) asks first. */
  private async del(args: string[]): Promise<void> {
    const target = args.find((a) => !a.startsWith('/'));
    if (!target) {
      this.out('Required parameter missing');
      return;
    }
    const { drive, parts } = resolvePath(target, this.drive, this.cwdOf);
    const node = await this.host.fs.find(drive, parts);
    if (node === null) {
      this.out(`Not ready reading drive ${drive}`);
      return;
    }
    // DEL FOLDER means every file in it
    const pattern = node?.dir ? '*.*' : (parts.pop() ?? '*.*');
    const list = await this.host.fs.listDir(drive, parts);
    const files = (list ?? []).filter((n) => !n.dir && dosMatch(pattern, n.name));
    if (!files.length) {
      this.out('File not found');
      return;
    }
    if (pattern === '*.*') {
      this.out('All files in directory will be deleted!');
      this.screen.print('Are you sure (Y/N)?');
      const yes = ((await readLine(this.screen, this.host.keys, [], 1)) ?? '').trim().toUpperCase() === 'Y';
      this.screen.print('\n');
      if (!yes) return;
    }
    let denied = false;
    for (const f of files) {
      if (f.remove) {
        try {
          await f.remove();
        } catch {
          this.out(`Unable to delete ${f.name}`);
        }
      } else denied = true;
    }
    if (denied) this.out('Access denied');
  }

  /** RD / RMDIR: an empty folder. */
  private async rd(arg: string): Promise<void> {
    if (!arg) {
      this.out('Required parameter missing');
      return;
    }
    const { drive, parts } = resolvePath(arg, this.drive, this.cwdOf);
    const node = parts.length ? await this.host.fs.find(drive, parts) : undefined;
    const cwd = this.cwdOf(drive);
    if (node?.dir && parts.length <= cwd.length && parts.every((p, i) => cwd[i] === p)) {
      this.out(`Attempt to remove current directory - ${arg}`);
      return;
    }
    if (!node?.dir || (await node.list?.())?.length) {
      this.out('Invalid path, not directory,');
      this.out('or directory not empty');
      return;
    }
    if (node.remove) await node.remove();
    else this.out('Access denied');
  }

  private async type(arg: string): Promise<void> {
    if (!arg) {
      this.out('Required parameter missing');
      return;
    }
    const { drive, parts } = resolvePath(arg, this.drive, this.cwdOf);
    const node = await this.host.fs.find(drive, parts);
    if (!node || node.dir || !node.read) {
      this.out('File not found');
      return;
    }
    const bytes = await node.read();
    let text = '';
    // Ctrl-Z (0x1A) ends a DOS text file; CRs are dropped so CR LF prints as one line break.
    for (const b of bytes) {
      if (b === 0x1a) break;
      if (b !== 13) text += String.fromCharCode(b);
    }
    this.screen.print(text.endsWith('\n') ? text : text + '\n');
  }

  /**
   * TIME and DATE, as in DOS 6.22: show the room's clock and ask for a new one (Enter keeps
   * it), or take it on the command line (TIME 11:30p, DATE 12-25-94). RESET (or /LOCAL), this
   * PC's own words, goes back to the real local time, on the command line or at the prompt.
   */
  private async setClock(what: 'time' | 'date', arg: string): Promise<void> {
    const time = what === 'time';
    const show = () => (time ? dosTime(deskNow()) : dosDate(deskDate()));
    if (/^\/\?$/.test(arg)) {
      this.out(time ? 'Displays or sets the system time.' : 'Displays or sets the system date.');
      this.out();
      this.out(time ? 'TIME [time | RESET]' : 'DATE [date | RESET]');
      this.out();
      this.out(time ? '  time    hours:minutes[:seconds[.hundredths]][a|p]' : '  date    month-day-year');
      if (time) {
        this.out('          An hour also works: 1pm, 2pm, 00, 23');
        this.out('          Or: dawn, sunrise, morning, day, noon, afternoon,');
        this.out('              dusk, sunset, evening, night, midnight');
      }
      this.out('  RESET   Go back to the real local time (/LOCAL works too)');
      this.out();
      this.out(
        `Type ${time ? 'TIME' : 'DATE'} with no parameters to display the current ${what} and a prompt for a new one. Press ENTER to keep the same ${what}.`,
      );
      return;
    }
    const reset = () => {
      resetDeskClock();
      unlockAchievement('desk-time-reset');
      this.out(`Current ${what} is ${show()}`);
      this.out('(the real local time)');
    };
    const isReset = (text: string) => /^(reset|\/local)$/i.test(text.trim());
    if (isReset(arg)) return reset();
    const set = (text: string): boolean => {
      const to = time ? parseDosTime(text, deskNow()) : parseDosDate(text, deskNow());
      if (!to) {
        this.out(time ? 'Invalid time' : 'Invalid date');
        return false;
      }
      setDeskClock(to);
      return true;
    };
    if (arg) {
      set(arg);
      return;
    }
    this.out(`Current ${what} is ${show()}`);
    if (time && typeof window !== 'undefined') window.dispatchEvent(new Event(DOS_TIME_EVENT));
    for (;;) {
      this.screen.print(time ? 'Enter new time: ' : 'Enter new date (mm-dd-yy): ');
      const line = await readLine(this.screen, this.host.keys, [], 20);
      this.screen.print('\n');
      if (line !== null && isReset(line)) return reset();
      if (line === null || !line.trim() || set(line)) return;
    }
  }

  private help(): void {
    for (const l of [
      'DIR [path] [/W] [/P]   List files          CD [path]   Change folder',
      'MD C:\\GM\\name        Make a folder for a new game',
      'A:  C:  D:             Change drive         TYPE file   Show a text file',
      'DEL file (*.GIF)       Delete files        RD [path]   Remove an empty folder',
      'CLS  VER  VOL  MEM  DATE  TIME  PATH',
      'TIME [11:30p | dusk]  DATE [12-25-94]  Set the clock    TIME RESET  Real time again',
      '',
      'GM          Start Game-Maker SE',
      'PLAYGAME    Play a Game-Maker game',
      'TERMINAL    Dial BBSes to download shareware',
      "SCOOT       Read your courier's mail (BBS calls bring letters)",
      'VPIC        View a GIF or JPEG picture (VPIC \\IMAGES\\TEDDY.GIF)',
      'BACKUP      Back up and restore saved games (BACKUP /? for help)',
      'HEXEDIT     Look inside a file byte by byte (HEXEDIT \\GM\\SAMPLE\\SAMPLE.GAM)',
      "ACHIEVE     What you've done so far: your merit badges",
      'OFFLINE     Copy the whole site here, to use with no connection',
      'ROOMFIX     Put the desk room back the way it started (ROOMFIX /?)',
      'FLAGS       List, set and back up what the PC remembers (FLAGS /?)',
      'A:\\<game>   Run the game on the disk in drive A:',
    ])
      this.out(l);
  }

  /**
   * Finds a program: NAME.EXT exactly when an extension is typed, otherwise NAME.COM, NAME.EXE
   * or NAME.BAT. A word with a drive or backslash searches only that folder; a bare name
   * searches the current folder, then each PATH folder in order. Only nodes that can run match.
   */
  private async findProgram(word: string): Promise<{ node: DosNode; at: { drive: string; parts: string[] } } | undefined> {
    const { drive, parts } = resolvePath(word, this.drive, this.cwdOf);
    const name = parts.pop() ?? '';
    const [base, ext] = splitName(name);
    // Like COMMAND.COM: within one folder FOO.COM beats FOO.EXE beats FOO.BAT (EXTS order),
    // and the current folder is searched before each PATH entry.
    const names = ext ? [name] : EXTS.map((e) => `${base}.${e}`);
    const where = word.includes('\\') || word.includes(':') ? [{ drive, parts }] : [{ drive, parts }, ...PATH.map((p) => resolvePath(p, 'C', this.cwdOf))];
    for (const w of where) {
      const list = await this.host.fs.listDir(w.drive, w.parts).catch((error: unknown) => {
        if (error instanceof BackupReadError && names.includes('FLAGS.EXE')) throw error;
        return undefined;
      });
      const node = names.map((want) => list?.find((n) => n.name === want && n.run)).find(Boolean);
      if (node) return { node, at: w };
    }
    return undefined;
  }
}
