// Guards for the Guide's printed listing, with optional MS-DOS 3.30 execution through PCjs.
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it, onTestFinished } from 'vitest';
import { runBatch } from '../../retro/dos/batch';
import { BOX } from './chaptersBox';
import { INSTALL_BAT, INSTALL_LESSON } from './installScript';

describe('Chapter 18 DOS installation example', () => {
  it('prints every batch line once, in order, in short page-sized parts', () => {
    const parts = [...INSTALL_LESSON.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)].map((m) => m[1]);
    expect(parts).toHaveLength(5);
    expect(`${parts.join('\n')}\n`).toBe(INSTALL_BAT);
    expect(parts.every((p) => p.split('\n').length <= 18)).toBe(true);
    expect(BOX.html).toContain(INSTALL_LESSON);
  });

  it('keeps the final copy warning accurate for the one-disk listing', () => {
    const parts = [...INSTALL_LESSON.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)].map((m) => m[1]);
    const oneDisk = [parts[0], parts[1], parts[2].replace('1 of 2', '1 of 1'), parts[4]].join('\n');
    expect(oneDisk.match(/^COPY /gm)).toHaveLength(1);
    expect(oneDisk).not.toMatch(/neither pass|both passes|copy passes/i);
  });

  it.each([
    { args: ['BAD', 'EXTRA'], message: /Use INSTALL/ },
    { args: ['BAD'], message: /Use INSTALL/ },
    { args: [], message: /GMIDIR is already set/ },
    { args: ['GAMES'], message: /GMIDIR is already set/ },
    { args: ['games'], message: /GMIDIR is already set/ },
  ])('exits before changing a preset GMIDIR with arguments $args', async ({ args, message }) => {
    const output: string[] = [];
    const unexpected = () => {
      throw new Error('The installer should exit before pausing or accessing files');
    };
    // Supply the caller's value and echo any attempted assignment while tracing the early exits.
    const listing = INSTALL_BAT.replaceAll('%GMIDIR%', 'C:\\CALLER').replace(/^SET /gm, 'ECHO SET ');
    await runBatch(
      {
        out: (line) => output.push(line),
        print: unexpected,
        prompt: unexpected,
        clear: unexpected,
        execute: unexpected,
        exists: unexpected,
        findBat: unexpected,
        waitKey: unexpected,
        breakTyped: () => false,
        terminate: unexpected,
      },
      listing,
      'INSTALL',
      args,
    );
    expect(output).toEqual([expect.stringMatching(message)]);
  });

  it('teaches literal drive-relative A:INSTALL only after selecting the floppy root', () => {
    expect(INSTALL_LESSON).toContain('<code>A:</code>, then <code>CD \\</code>, then');
    expect(INSTALL_LESSON).toContain('<code>A:INSTALL</code> for <code>C:\\SANDBOX</code>');
    expect(INSTALL_LESSON).toContain('<code>A:INSTALL GAMES</code>');
    expect(INSTALL_LESSON).toContain('<code>B:INSTALL</code>');
    expect(INSTALL_LESSON).toContain('A:INSTALL does not change the current drive');
  });

  it('includes a real named-game label image with an accessible install-line alternative', () => {
    expect(INSTALL_LESSON).toMatch(/<img[^>]+src="[^"]+"[^>]+alt="Snowbound[^"\n]*A:INSTALL/);
    expect(INSTALL_LESSON).toContain('Figure 18-1.');
    expect(INSTALL_LESSON).toContain('not the SANDBOX example’s game files');
  });

  it('uses ASCII, short labels and only DOS 3.3 internal commands', () => {
    expect(INSTALL_BAT).toMatch(/^[\x09\x0a\x20-\x7e]+$/);
    const lines = INSTALL_BAT.trim().split('\n');
    const labels = lines.filter((l) => l.startsWith(':')).map((l) => l.slice(1));
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.every((l) => l.length <= 8)).toBe(true);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(127);
      if (!line.startsWith(':')) expect(line).toMatch(/^@?(ECHO|IF|SET|GOTO|PAUSE|MD|COPY|FOR|REM)( |$)/);
      for (const [, target] of line.matchAll(/GOTO (\w+)/g)) expect(labels).toContain(target);
    }
    expect(INSTALL_BAT).not.toMatch(/SET \/P|CHOICE|COPY \/Y|IF ERRORLEVEL|%~|&&|\|\|/i);
  });

  it('uses SANDBOX for both destinations and the printed hard-drive launch', () => {
    expect(INSTALL_BAT).toContain('SET GMIDIR=C:\\SANDBOX');
    expect(INSTALL_BAT).toContain('SET GMIDIR=C:\\GAMES\\SANDBOX');
    expect(INSTALL_BAT).toContain('ECHO C:\nECHO CD %GMIDIR%\nECHO CONFIG\nECHO SANDBOX.EXE');
    expect(INSTALL_LESSON).not.toMatch(/DEMO|GLUB/);
    expect(INSTALL_BAT.indexOf('MD C:\\GAMES')).toBeLessThan(INSTALL_BAT.indexOf('MD %GMIDIR%'));
    expect(INSTALL_BAT).toContain('IF NOT EXIST %GMIDIR%\\NUL GOTO failed');
  });

  it('retries wrong disks, preserves source drive and avoids the DOS 3.3 trailing-slash COPY trap', () => {
    for (const n of [1, 2]) {
      expect(INSTALL_BAT).toContain(`IF EXIST DISK${n}.ID GOTO copy${n}`);
      expect(INSTALL_BAT).toContain(`GOTO disk${n}`);
    }
    expect(INSTALL_BAT.match(/^COPY \/B \*\.\* %GMIDIR% \/V$/gm)).toHaveLength(2);
    expect(INSTALL_BAT.match(/^FOR %%F IN/gm)).toHaveLength(2);
    expect(INSTALL_BAT).not.toMatch(/^(?:[A-Z]:|CD |DEL |ERASE |RD )/m);
    expect(INSTALL_LESSON).toContain('old DOS COPY skips empty files');
    expect(INSTALL_LESSON).toContain('identical <code>INSTALL.BAT</code>');
  });

  it('labels disk two as illustrative and does not promise automatic copy success', () => {
    expect(INSTALL_BAT).toContain('REM Disk 2 is ONLY an example of multi-disk installation.');
    expect(INSTALL_LESSON).toContain('Disk two below is only an example');
    expect(INSTALL_LESSON).toContain('A game that fits on\n  one disk needs only one.');
    expect(INSTALL_BAT.match(/Any COPY error\?/g)).toHaveLength(2);
    expect(INSTALL_BAT).toContain('The game may be incomplete.');
    expect(INSTALL_BAT).not.toContain('Installation successful');
    expect(INSTALL_LESSON).toContain('not a truncated file');
  });
});

const rootDir = 'C:\\SANDBOX';
const gamesDir = 'C:\\GAMES\\SANDBOX';

const cases = [
  { name: 'long invalid first argument', args: 'x'.repeat(110), outcome: 'usage', dest: '' },
  { name: 'long invalid second argument', args: 'GAMES ' + 'x'.repeat(110), outcome: 'usage', dest: '' },
  { name: 'extra argument', args: 'GAMES EXTRA', outcome: 'usage', dest: '' },
  { name: 'default destination', args: '', outcome: 'success', dest: rootDir },
  { name: 'GAMES destination', args: 'GAMES', outcome: 'success', dest: gamesDir },
  { name: 'blocked default destination', args: '', outcome: 'failure', dest: rootDir },
  { name: 'blocked GAMES destination', args: 'GAMES', outcome: 'failure', dest: gamesDir },
];

// The retro PC handles IF, GOTO and PAUSE. Use the host for GMIDIR and expand the
// file loop over a single source file. PCjs below executes the printed listing verbatim.
it.each(cases)('traces $name with GMIDIR unset', async ({ args, dest, outcome }) => {
  let gmidir = '';
  const output: string[] = [];
  const pauses: string[] = [];
  const copies: string[] = [];
  const words = args ? args.split(' ') : [];
  const listing = INSTALL_BAT.split('\n')
    .map((line) => {
      // Exercise the fall-through when COMMAND.COM cannot execute an expanded IF.
      if (line.startsWith('IF ') && line.replace(/%([12])/g, (_, n: string) => words[Number(n) - 1] ?? '').length > 127) return 'REM';
      return line
        .replace(/^SET GMIDIR=/, 'ECHO GMIDIR=')
        .replace(/^IF (NOT )?"%GMIDIR%"=="([^"]*)"/, 'IF $1EXIST GMIDIR=$2')
        .replace(/^FOR %%F IN \(\*\.\*\) DO (.*)$/, (_, command: string) => command.replaceAll('%%F', 'CHECK.DAT'));
    })
    .join('\n');
  await runBatch(
    {
      out: (line) => {
        if (line.startsWith('GMIDIR=')) gmidir = line.slice(7);
        else output.push(line.replaceAll('%GMIDIR%', gmidir));
      },
      exists: async (path) => (path.startsWith('GMIDIR=') ? path.slice(7) === gmidir : !(outcome === 'failure' && path === 'C:\\NUL')),
      waitKey: async () => {
        pauses.push(gmidir);
        return false;
      },
      execute: async (line) => {
        copies.push(line.replaceAll('%GMIDIR%', gmidir));
      },
      findBat: async () => undefined,
      breakTyped: () => false,
      terminate: async () => false,
      print: () => {},
      clear: () => {},
      prompt: () => '',
    },
    listing,
    'INSTALL',
    words,
  );
  expect(pauses[0]).toBe(dest || undefined);
  expect(gmidir).toBe('');
  expect(copies).toEqual(outcome === 'success' ? Array<string>(2).fill(`COPY /B *.* ${dest} /V`) : []);
  if (outcome === 'usage') expect(output).toEqual(['Use INSTALL or INSTALL GAMES from the source disk root.']);
  else expect(output).toContain(outcome === 'success' ? `CD ${dest}` : 'INSTALL STOPPED. Check environment, drive, space and disk errors.');
});

// PCJS_DIR points to Jeff Parsons's PCjs checkout with the MS-DOS 3.30 system disk available.
// Boot a private C: and put both markers on A: so DOS can complete both COPY passes.
const pcjs = process.env.PCJS_DIR;
describe.runIf(pcjs)('MS-DOS 3.30 Guide installer', () => {
  it.each(cases)(
    '$name',
    async ({ args, outcome, dest }) => {
      const dir = mkdtempSync(join(tmpdir(), 'guide-dos-'));
      onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
      const floppy = join(dir, 'a');
      const hardDisk = join(dir, 'c');
      mkdirSync(floppy);
      mkdirSync(hardDisk);
      const write = (folder: string, name: string, body: string) => writeFileSync(join(folder, name), body.replaceAll('\n', '\r\n'), 'ascii');
      write(floppy, 'INSTALL.BAT', INSTALL_BAT);
      // Chaining keeps CALL's extra five characters out of the long DOS command line.
      write(floppy, 'RUN.BAT', `@ECHO OFF\nINSTALL ${args}\n`);
      for (const marker of ['DISK1.ID', 'DISK2.ID']) write(floppy, marker, marker + '\n');
      write(floppy, 'CHECK.DAT', 'FROM DISK\n');
      mkdirSync(join(hardDisk, 'GAMES'));
      for (const [path, folder] of [
        [rootDir, 'SANDBOX'],
        [gamesDir, 'GAMES/SANDBOX'],
      ]) {
        if (outcome === 'failure' && path === dest) write(hardDisk, folder, 'Blocks MD\n');
        else {
          mkdirSync(join(hardDisk, folder));
          write(join(hardDisk, folder), 'CHECK.DAT', 'ORIGINAL\n');
        }
      }
      const inspect = [rootDir, gamesDir].map((path) => `IF EXIST ${path}\\CHECK.DAT TYPE ${path}\\CHECK.DAT`).join('\n');
      write(
        hardDisk,
        'AUTOEXEC.BAT',
        ['@ECHO OFF', 'VER', 'A:', 'SET GMIDIR=', inspect, 'ECHO BEGIN', 'CALL RUN', 'ECHO END', inspect, 'ECHO GMIDIR=[%GMIDIR%]', 'C:\\QUIT', ''].join('\n'),
      );

      const node = process.execPath;
      const pc = join(pcjs!, 'tools/pc/pc.js');
      execFileSync(node, [join(pcjs!, 'tools/diskimage/diskimage.js'), `--dir=${floppy}`, `--output=${dir}/a.json`, '--target=1440K']);
      execFileSync(node, [pc, '--system=msdos:3.30', `--dir=${hardDisk}`, `--save=${dir}/c.json`]);
      const command = promisify(execFile)(node, [pc, '--speed=8', '--local', `--disk=${dir}/c.json`, `--diskette=${dir}/a.json`, '--dir=none', '--nosync'], {
        cwd: dir,
        timeout: 45000,
      });
      let pending = '';
      const pause = 'Strike a key when ready';
      command.child.stdout!.on('data', (chunk: string) => {
        pending += chunk;
        if (pending.includes(pause)) {
          pending = '';
          command.child.stdin!.write(' ');
        }
      });
      const { stdout } = await command;
      const log = stdout.replaceAll('\r', '');
      expect(log).toContain('MS-DOS Version 3.30');
      const [, before, install, after] = /MS-DOS Version 3\.30[^\n]*\n([\s\S]*?)BEGIN\n([\s\S]*?)END\n([\s\S]*)/.exec(log) ?? [];
      expect(after, log).toBeDefined();
      expect(after).toContain('GMIDIR=[]');
      if (outcome === 'usage') {
        expect(before.trim()).toBe('ORIGINAL\nORIGINAL');
        expect(after.trim()).toBe('ORIGINAL\nORIGINAL\nGMIDIR=[]');
        expect(install).toContain('Use INSTALL');
        expect(install).not.toContain('Installing to');
        expect(install).not.toContain(pause);
      } else {
        expect(install.split(pause)[0]).toContain(`Installing to ${dest}\nSame-name files will be overwritten.`);
        expect(install).toContain(`Ctrl+C, then Y cancels. Any other key continues.\n${pause}`);
        if (outcome === 'failure') {
          expect(install).toContain('INSTALL STOPPED. Check environment, drive, space and disk errors.');
          expect(after.trim()).toBe('ORIGINAL\nGMIDIR=[]');
        } else {
          expect(install).toContain(`CD ${dest}\nCONFIG\nSANDBOX.EXE`);
          expect(after.trim()).toBe((dest === rootDir ? 'FROM DISK\nORIGINAL' : 'ORIGINAL\nFROM DISK') + '\nGMIDIR=[]');
        }
      }
    },
    60000,
  );
});
