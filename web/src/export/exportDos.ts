// Builds a ZIP that runs under DOS/DOSBox: the game's files in their original formats,
// the CD's stand-alone player (XFERPLAY.EXE) renamed after the .gam file, the Sound
// Blaster voice driver, a CONFIG.BAT and instructions. A player customized to ask for other
// file extensions (dosPlayer/fileExtensions.ts) gets the game's files renamed to match, with
// the names inside its .gam, slide lists and backdrops rewritten (project/extensionNames.ts).
import { createZip, type ZipEntry } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { normalize, type GameFiles } from '../project/files';
import { textBytes } from '@lewismoten/gamemaker-sandbox-engine/formats/binary';
import { DOS_NAME, dosNames, dosNameProblems, gameRefs } from './dosNames';
import { recordedAudioNotice, recordedClips } from './recordedAudio';
import { applyPlayerPatches, type PreservedParts } from '@lewismoten/gamemaker-sandbox-archives/player/applyPatches';
import type { PlayerPatches } from '@lewismoten/gamemaker-sandbox-engine/player/patchRules';
import { playerChanges, renamedFiles } from '../dosPlayer/describePatches';
import { extensionClashes, extensionMap } from '@lewismoten/gamemaker-sandbox-engine/player/fileExtensions';
import { WEB_ONLY } from './webOnly';

import type { AboutGame } from '../project/aboutGame';
import { DIZ_NAME, fileIdDiz } from '../project/fileIdDiz';
import { rewriteNames, swapExtension } from '@lewismoten/gamemaker-sandbox-archives/project/extensionNames';

interface DosExportOptions {
  title: string;
  gam: string;
  /** Where the built Game-Maker: Sandbox Edition app is served from (its dos/ folder is used). */
  appBase?: string;
  /** The project's DOS player customizations (dosPlayer/playerRecord.ts), written into its copy of XFERPLAY.EXE. */
  player?: PlayerPatches;
  /** An imported 3.00 player's own bytes no setting explains (dosPlayer/playerOrigin.ts keptParts), written back as they were. */
  kept?: PreservedParts;
  /** Build-time callers supply the CD runtime directly, without HTTP or browser globals. */
  runtime?: { player: Uint8Array; driver: Uint8Array; help?: Uint8Array };
  /** "About this game" (project/aboutGame.ts) and the game's version: written as FILE_ID.DIZ. The game's own files stay as they are. */
  about?: AboutGame;
  version?: string;
  /** A fixed timestamp makes catalog distributions reproducible. */
  date?: Date;
}

// Compatibility exports; non-DOS callers import the small helpers directly.
export { dosNames, dosNameProblems } from './dosNames';

/**
 * Stored name -> its name in the DOS folder, for every file the player's renamed extensions
 * change: all of each kind but text files the game doesn't name (a read-me stays .TXT). Bytes
 * of the .gam and the slide lists and backdrops it names get their names inside rewritten.
 */
function extensionRenames(files: GameFiles, gam: string, names: Map<string, string>, map: Map<string, string>) {
  const refs = gameRefs(files, gam);
  const renames = new Map<string, string>();
  const rewrite = new Set<string>();
  for (const [stored, dos] of names) {
    const ext = (/\.([^.]*)$/.exec(dos)?.[1] ?? '').toLowerCase();
    const named = refs.has(normalize(dos)) || stored === gam;
    if (map.has(ext) && (ext !== 'txt' || named)) renames.set(stored, swapExtension(dos, map));
    if (named && /\.(gam|lst|bkd)$/i.test(dos)) rewrite.add(stored);
  }
  return { renames, rewrite };
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not fetch ${url} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function exportDos(files: GameFiles, opts: DosExportOptions): Promise<{ name: string; zip: Uint8Array; exe: string }> {
  const stem = opts.gam.replace(/\.gam$/i, '').toUpperCase();
  if (!DOS_NAME.test(stem))
    throw new Error(
      `“${opts.gam}” is not a DOS file name (up to 8 letters or digits), so the game’s .EXE can’t be named after it. Rename the .gam file first.`,
    );
  const { dosInstallFiles, isGeneratedDosInstall } = await import('./dosInstall');
  const cd = dosNames(files, opts.gam);
  const exts = extensionMap(opts.player);
  const changes = playerChanges(opts.player ?? {});
  const gamExt = (exts.get('gam') ?? 'gam').toUpperCase();
  const readmeBytes = textBytes(
    readme(opts.title, stem, recordedAudioNotice(recordedClips(files), 78, '  '), changes, renamedFiles(opts.player ?? {}), gamExt, !!opts.kept).replace(
      /\n/g,
      '\r\n',
    ),
  );
  // a DOS download imported again holds this export's own read-me: written fresh, not kept beside a new one
  const stored = files
    .names()
    .filter((n) => !WEB_ONLY.test(n) && !isGeneratedDosInstall(n, files.get(n)!, stem) && !isOwnReadme(n, files.get(n)!, readmeBytes));
  const clash = [...extensionClashes(opts.player)][0];
  if (clash) throw new Error(`The DOS player’s Files tab gives two kinds of file one extension (${clash[1]}); change one first.`);
  const ext = extensionRenames(files, normalize(opts.gam), new Map(stored.map((n) => [n, cd.get(n) ?? n])), exts);
  const renamed = new Map(stored.map((n) => [n, ext.renames.get(n) ?? cd.get(n) ?? n]));
  const names = stored.map((n) => renamed.get(n)!);
  const twice = names.filter((n, i) => names.findIndex((m) => m.toUpperCase() === n.toUpperCase()) !== i);
  if (twice.length) throw new Error(`With the DOS player’s renamed extensions, two files would both be named ${twice[0].toUpperCase()}; rename one first.`);
  const bad = dosNameProblems(names);
  if (bad.length) throw new Error(`These file names won’t work in DOS (use up to 8 letters or digits plus a 3 letter extension): ${bad.join(', ')}`);
  const exe = `${stem}.EXE`;
  if (names.some((n) => [exe, 'SNDBLAST.DRV', 'CONFIG.BAT', 'INSTALL.BAT', 'INSTALL.TXT'].includes(n.toUpperCase()))) {
    throw new Error(`The game already has a file named ${exe}, SNDBLAST.DRV, CONFIG.BAT, INSTALL.BAT or INSTALL.TXT; rename or remove it first.`);
  }
  // the player's read-me goes beside the game's own README.TXT as PLAYER.TXT, so it needs one of the two names free
  const taken = (n: string) => names.some((m) => m.toUpperCase() === n);
  const readmeName = taken('README.TXT') ? 'PLAYER.TXT' : 'README.TXT';
  if (taken(readmeName)) throw new Error('The game already has files named README.TXT and PLAYER.TXT; rename or remove one first.');

  const runtime = opts.runtime ?? (await loadRuntime(opts.appBase));
  let player = runtime.player;
  const driver = runtime.driver;
  if (changes.length || opts.kept) player = applyPlayerPatches(player, opts.player ?? {}, opts.kept);
  const help: ZipEntry[] = runtime.help && !names.some((n) => n.toUpperCase() === 'CONFIG.HLP') ? [{ name: 'CONFIG.HLP', data: runtime.help }] : [];

  const entries: ZipEntry[] = [
    { name: exe, data: player },
    { name: 'SNDBLAST.DRV', data: driver },
    // Playgame shows its sound/video setup screen when run with "config".
    { name: 'CONFIG.BAT', data: textBytes(`@ECHO OFF\r\n${stem} config\r\n`) },
    ...dosInstallFiles(stem),
    ...help,
    ...stored.map((n) => ({ name: renamed.get(n)!.toUpperCase(), data: ext.rewrite.has(n) ? rewriteNames(files.get(n)!, exts) : files.get(n)! })),
    // (beside the game's own README.TXT, if it has one, under another name)
    { name: readmeName, data: readmeBytes },
  ];
  // the board-style description, unless the game's own files already include one
  const written = opts.about && Object.keys(opts.about).length && !names.some((n) => n.toUpperCase() === DIZ_NAME);
  const diz = written ? fileIdDiz(opts.about!, opts.title, opts.version) : undefined;
  if (diz) entries.push({ name: DIZ_NAME, data: diz });
  return { name: `${stem.toLowerCase()}.zip`, zip: await createZip(entries, opts.date), exe };
}

/** A README.TXT or PLAYER.TXT with exactly the bytes this export writes: one an earlier DOS download left, not the author's. */
function isOwnReadme(file: string, data: Uint8Array, mine: Uint8Array): boolean {
  return /^(README|PLAYER)\.TXT$/i.test(file) && data.length === mine.length && data.every((b, i) => b === mine[i]);
}

/** Runtime files from the site's CD copy; catalog builds supply these bytes themselves. */
async function loadRuntime(appBase?: string): Promise<NonNullable<DosExportOptions['runtime']>> {
  const base = appBase ?? new URL('./', location.href).href;
  let player: Uint8Array;
  let driver: Uint8Array;
  try {
    player = await fetchBytes(new URL('dos/xferplay.exe', base).href);
    driver = await fetchBytes(new URL('dos/sndblast.drv', base).href);
  } catch {
    throw new Error('The DOS player is not part of this build (it is copied from cd/gm by the website build).');
  }
  const help = await fetchBytes(new URL('dos/config.hlp', base).href).catch(() => undefined);
  return { player, driver, help };
}

function readme(title: string, stem: string, audio: string | undefined, changes: string[], exts: string[], gamExt: string, kept: boolean): string {
  return `${title}
${'='.repeat(title.length)}

A Game-Maker 3.00 game for DOS. ${stem}.EXE is Game-Maker's stand-alone player;
it plays ${stem}.${gamExt} and the other files in this folder.${
    exts.length
      ? `
Its files use other extensions than Game-Maker's own (${exts.join(', ')}),
as some 1990s authors did, so other copies of Game-Maker 3.0 won't open them.`
      : ''
  }

On a DOS PC, read INSTALL.TXT for hard-disk installation, manual copying,
floppy disks and sound setup. Run INSTALL from the source directory.

Play it in DOSBox (https://www.dosbox.com)
  1. Unzip this folder somewhere, for example C:\\GAMES\\${stem} or ~/games/${stem}.
  2. Start DOSBox and type:
       mount c <the folder you unzipped into>
       c:
       ${stem}
  3. The first time, a setup screen asks about your sound card and VGA card.
     For DOSBox choose "Sound Blaster", port 220, interrupt 7, and leave the
     VGA chip on "Auto-Detect". Run CONFIG to change these later.

Keys
  F1 the game's instructions, F2 status, F3 music on/off, F4 sound on/off,
  F5 save, F6 load, Esc leaves a level. The game's own keys are in its
  instructions.

Made with Game-Maker by Recreational Software Designs, exported by Game-Maker: Sandbox Edition
(a modified fork of RSD Game-Maker 3.0: https://github.com/lewismoten/GameMaker-SandboxEdition).

Notices
  ${
    changes.length || kept
      ? `${stem}.EXE is Game-Maker 3.00's XFERPLAY.EXE from the Game-Maker CD, customized
  by this game's author in Game-Maker: Sandbox Edition's DOS player panel. Only these
  changed (each the same length or shorter, in place):
${changes.map((c) => `    - ${c}`).join('\n')}${
          kept
            ? `\n  Other bytes are as the player this game was imported from had them (such as\n  an About page of its author's own), written back unchanged.`
            : ''
        }
  CONFIG.HLP is its setup screen's help text, from the same CD.`
      : `${stem}.EXE is Game-Maker 3.00's XFERPLAY.EXE as it came on the Game-Maker CD, and
  CONFIG.HLP its setup screen's help text, from the same CD.`
  }
  Game-Maker's source code was released under the MIT License:

${MIT_NOTICE}

  ${stem}.EXE also holds Borland C++'s run-time library (Copyright 1991 Borland
  Intl.) and Creative's Sound Blaster FM music functions (Copyright (c) Creative
  Technology Pte Ltd, 1990), which it was built with. SNDBLAST.DRV is Creative's
  Sound Blaster voice driver (Copyright (c) Creative Technology Pte Ltd.,
  1989-1990. All rights reserved), included as Game-Maker's Transfer utility
  included it with every game. These parts are their owners' and are not
  covered by the MIT License. Sound Blaster is a trademark of Creative
  Technology Ltd.
${audio ? `\n${audio}\n` : ''}`;
}

/** Game-Maker's MIT License, as Andy Stone released the source (LICENSE). */
const MIT_NOTICE = `  Copyright (c) 2014 gandrewstone

  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:

  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.

  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  SOFTWARE.`;
