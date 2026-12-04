# `retro/`: the PC

Part of the [source map](../README.md).

The PC, shared by the desk and `dos.html`, importing nothing from `desk/`. The
page around it supplies `computer/setup.ts` `ComputerOptions`; `computer/monitor.css` styles its
picture; `host.ts` is what programs on it can use.

- `energySnore.ts`: the parody power-saving logo (a sleepy star, ENERGY SNORE) in the BIOS boot screen's top-right corner, drawn as 136x80 pixel art (`energySnoreArt.ts`, readable ASCII rows in white and cyan) cut into redefined 8x16 character glyphs, as the 1990s BIOSes did (`TextScreen.defineGlyphs` / `resetGlyphs`). The POST screen with the logo stays up about 2.5 s, also on a quick boot.
- `computer.ts`: power and programs (the boot reads its drives as a PC did: the floppy's seek test, a try of A: for a boot disk, the hard disk, the CD-ROM driver's test of its drive; `onDriveAccess` lights them), with `computer/` (`drives.ts` (A:, C: and D:, the Sample CD with its SAMPLES folder), game folders in
  `folders.ts`, its sound line `pcAudio.ts`, the Sound Blaster card `soundBlaster.ts`, and the boot's mouse line `mouseDriver.ts`, which now and then has a day of its own).
  `leaveProgram.ts` and `saveFirst.ts` get it back to the DOS prompt for a disk; `diskSwap.ts` says
  which utilities keep running while the disk in A: is swapped instead.
  Its game player receives an audio engine configured from the remembered sound-card switch.
  `Computer.setSoundCard` changes FM/digital output and PC-speaker routing in the active
  session, preserving the player, progress and keyboard state.
- `dos/`: COMMAND.COM (`shell.ts`), the file system (`vfs.ts`, `hardDisk.ts`, what C: gained in
  `cDriveStore.ts`), the floppies (`disks.ts`), the room's one clock (`deskClock.ts`), the
  designers' file handling (`workArea.ts`) and file picker (`picker.ts`).
  `TIME` accepts numeric hours (`TIME 1pm`, `TIME 23`) and room shortcuts:
  midnight (00:00), dawn/sunrise (07:15), morning (09:00), day/noon (12:00),
  afternoon (14:00), dusk/sunset (16:54), evening (18:00), and night (22:00).
  These keep the current date and update the room immediately; `TIME RESET` restores local time.
- `text/`: 80×25 text mode (`textScreen.ts`, `textInput.ts`, CP437 (from the engine package, `@lewismoten/gamemaker-sandbox-engine/text/cp437`)) and Game-Maker's text UI
  (`textUi.ts`).
- `gm.ts`: GM.EXE's menus. `gmReg/`: Game-Maker's registration and copy check (`chk.ts`,
  `registration.ts`, `copyCheck.ts`; `tourPretend.ts` makes the PC pretend to be unregistered while the guided tour plays); `regSide.ts` (loaded by `regSideLater.ts`, asked for by
  `regDesk.ts`) puts the Owner's Guide (`regGuidePanel.ts`) and registration card (`regCardPanel.ts`,
  `mailCard.ts`) beside the monitor;
  `replyMail.ts` remembers RSD's reply.
- `hexedit/`: HEXEDIT.EXE (`hexEdit.ts`, `hexFiles.ts`) and its map of each file format
  (`structure.ts` the map and its Builder; `structureGm.ts` Game-Maker's formats,
  `structureMedia.ts` the media files). `view/`: VPIC.EXE (`vpic.ts`) and the VGA/SVGA picture
  screen (`picture.ts`).
- `hacks/fastPlay.ts` (its manual and FILE_ID.DIZ in `hacks/fastPlayText.ts`, for the BBS list): FASTPLAY ON bypasses first-run hardware setup; OFF restores it for
  unconfigured games and STATUS reports the choice. CONFIG.BAT and PLAYGAME’s Configure
  menu force a game’s setup. Hardware choices live in browser preferences, outside DOS files.
  Download FASTPLAY.ZIP from the Sandbox BBS W)arez area (the access code is in its bulletins).
  PKUNZIP installs FASTPLAY.EXE and FASTPLAY.DOC under C:\DOWNLOAD\FASTPLAY;
  run `C:\DOWNLOAD\FASTPLAY\FASTPLAY ON`, `OFF` or `STATUS`. These are the retro PC's
  simulated programs, like the other BBS tools; the downloaded EXE is not a native DOS binary.
  The shared player supplies the same controls on its start screen; previews and recordings skip them.
- `hacks/reggie.ts` (manual and FILE_ID.DIZ in `hacks/reggieText.ts`): REGGIE shows who the rubber
  chicken is, `REGGIE SIR` restores Sir Reginald and `REGGIE LADY` crowns Lady Regina again
  (`chicken/`). Download REGGIE.ZIP from the W)arez area; the site follows at once.
- `hacks/`: the BBS's utilities, SAVEHACK, BACKUP, GMCRACK, PLAYHACK, the GM30 installer and the
  rest (`saveHack.ts`, `backupExe.ts`, `playHack.ts`, which edits a game of yours' DOS player
  patches as the editor's panel does, picking a kind of game first in `playHackGroups.ts` or the game on the disk in A: in `playHackDisk.ts`, `gmcrack.ts` with its serials and RESERIAL in `gmcrackSerial.ts`,
  `cracktro.ts`, `gm30Install.ts`, their words in `*Text.ts`, their look in `dosUi.ts`, what they
  add to C: in `deskFiles.ts` and `pcExtras.ts`, which also keeps the serial in PLAYGAME.EXE):
  debugging tools for registration modes, saved games and backups, dressed as 1990s scene
  programs.
- `hacks/patchingText.ts`: PATCHING.TXT and its FILE_ID.DIZ, the Warez area's text-only PATCHING.ZIP (a release in `bbs/warezArea.ts`). THE BLOCKSMITH's friendly how-to: patch your own game's player, back up first, same length, HEXEDIT or PLAYHACK, credits and registration left alone. Test: `hacks/patchingText.test.ts`.
- `hacks/flags.ts`, `flagsItems.ts`, `flagsBackup.ts`, `flagsText.ts`, `flagsPlayed.ts` (PLAYED: games counted for badges): FLAGS.EXE in C:\DOS and in
  the BBS's Warez area (FLAGS.ZIP, with a FILE_ID.DIZ and FLAGS.NFO). `FLAGS` lists the PC's
  hard-to-reach browser state (badges, felt eggs, tin hearts, score trophy tiers, the hint line
  bill, registration mail, the BBS caller file, the room clock, registration; the bonus-game row
  only once one is open, never by name). `SET`/`CLEAR`/`RESET <what>|ALL` change it (`SET HEARTS 3`
  counts exactly 3 as found, as overrides over the saves, like EGG.EXE's; `SET TROPHY BEST 2`),
  `/BACKUP` and `/RESTORE` keep and put back everything in C:\DOS\FLAGS.BAK (made by the first
  change when none exists). It never writes a game save (SAVEHACK's job); `replaceAchievements` in
  achievements/store.ts is its one way to take a badge away. Tests: `hacks/flags.test.ts`.
- `hacks/roomFix.ts`, `roomFixItems.ts` and `roomFixText.ts` (its FILE_ID.DIZ and ROOMFIX.DOC): ROOMFIX.EXE in C:\DOS and in the BBS's Warez area (ROOMFIX.ZIP) (`/SAFE`, `/FULL`, `/ROOM`,
  `/ALL`, names like `LIGHTS MUG`, `/?`) puts the desk room's small remembered states back: the toy
  safe's door (coins and treats kept unless `/FULL`), lights, wall-clock lume paint, mug, mouse pad,
  mouse spot and shelf front. The DOS page may not load the desk, so it names the storage keys itself
  and a test checks each is still its owner's. It never touches saves, achievements, eggs or hearts.

## `bbs/`: the terminal and the BBSes

The terminal (`term.ts`) and the BBSes; TERMINAL.EXE's dialing
directory and calls are `bbs.ts`.

The first call that connects to a board brings home a letter for Scoot (`courierMail.ts`), read
with SCOOT.EXE in `C:\COMM` (`../courier/scootExe.ts`).

- The boards: THE -= S A N D B O X =- BBS (`sandbox.ts`, its name in `bbsName.ts`, ANSI art in
  `ansiArt.ts`) and The Sofa (`sofa.ts`, its number in `sofaPhone.ts` for the printed pieces; its
  files, pictures and SPAM in `sofaFiles.ts`, `sofaPictures.ts` and `sofaSpam.ts`).
- `bbs/signupAccounts.ts`: callback-verified handles, separated by board, with fictional
  555-01xx home numbers. The desk backup includes the records; storage failures keep them
  usable for the visit and restored records take effect without reloading.
- `bbs/signup.ts`: NEW-account callback verification: disconnect, incoming RING,
  timed ATA answer, confirmation code, and only then account persistence. Busy lines,
  missed calls, wrong codes, cancellation and PC shutdown leave no verified account.
  Canceled callback/answer delays never ring or reconnect a stopped PC.
  The flow uses the terminal modem on both Desk and DOS; the wall handset stays hung up.
  Choose NEW at either board’s login, pick a handle and a fictional 555-01xx number, note
  the four-digit code, then consent to the callback. After NO CARRIER and RING, type ATA
  and Enter, followed by the code. Up to five rings and three code attempts are allowed.
  Signup and returning login both accept handles up to 24 characters on either board.
  A verified local handle can log in again without repeating the callback or the legacy
  pretend-password prompt. Guest visits still work without an account.
- Their file areas: listings a screen at a time (`pager.ts`) with FILE_ID.DIZ (`fileId.ts`), the
  GIF Gallery (`gallery.ts`, `gifArea.ts`), the Warez area (`warezArea.ts`), the upload/download
  ratio (`ratio.ts`) and PKUNZIP after a download (`pkunzip.ts`).
- The line: modem sound (`modem.ts`); `lineSpeed.ts` is the modem's speed, 300 baud to Unlimited,
  `pacedQueue.ts` sends the boards' text and `transfer.ts` their files at it, and
  `lineSpeedControls.ts` picks it on the desk's modem and in `dos.html`'s ⋯ menu; `pickup.ts` is
  someone picking up the kitchen extension.
  Picture transfers decode CRC-verified 128-byte prefixes; `Term.checkCarrier` holds the last
  verified picture while the line drops, and then reports NoCarrier. It never paints random
  pixels over the image. Completed pictures are kept even if carrier drops before a viewer key.
  Baseline JPEGs reveal complete MCU blocks; progressive DC/refinement scans update only
  completed MCUs. Space and the room’s time warp finish a transfer; Escape cancels it.
- `tdd.ts` calls a TTY from TERMINAL, in Baudot (`baudot.ts`), to Mrs. Novak's script
  (`ttyTalk.ts`), with `ttyInfo.ts` on TTYs in 1994.
- The Sandbox BBS's door game, TIC-TAC-TOE BY MODEM, is `ticTacToe.ts` (rules, the other caller,
  the saved game) and `ticTacToeDoor.ts` (its screen); its R)egister menu, `rsdLine.ts`, is RSD's
  registration line: a name and serial number get TELLREG's registration number.

The desk can supply live `ComputerOptions.turbo` and `cpuName` callbacks separately from engine costs, so independent disk timing does not change the physical TURBO switch or BIOS CPU label. Other hosts retain their existing defaults.
