# `retro/hacks/`: the Warez area's programs and the PC's utilities

Part of [`retro/`](../README.md) and the [source map](../../README.md). Utilities of the kind passed around BBSes in the 1990s, plus the fictional scene releases in the Sandbox BBS's Warez area. Most are DOS programs on the PC; each has a `...Text.ts` for its .NFO, FILE_ID.DIZ or manual, kept apart so the BBS file list can show the words without loading the program. The parent README has the full account of what each does.

Entry points: `retro/computer.ts` runs them from the DOS prompt; `retro/bbs/warezArea.ts` and `sofaFiles.ts` list them.

- `saveHack.ts`, `saveGames.ts`, `saveHackText.ts`: SAVEHACK.EXE, a save game editor, and the games it works on.
- `backupExe.ts`, `backupArgs.ts`: BACKUP.EXE in C:\DOS and its command line.
- `gmcrack.ts`, `gmcrackSerial.ts`, `gmcrackText.ts`, `cracktro.ts`: GMCRACK.EXE, its made-up serials, its words and its intro.
- `playHack.ts`, `playHackDisk.ts`, `playHackGroups.ts`, `playHackText.ts`: PLAYHACK.EXE, which edits a game's player.
- `gm30Install.ts`, `gm30Text.ts`: the "rip" of Game-Maker 3.00 and its installer.
- `patchingText.ts`: PATCHING.TXT and its FILE_ID.DIZ.
- `flags.ts`, `flagsItems.ts`, `flagsBackup.ts`, `flagsPlayed.ts`, `flagsText.ts`: FLAGS.EXE, the desk PC's hard-to-see browser state. `flagsDesk.ts` holds the newer desk items (GRADES for Starter grades and graduations, COURIER, BUDDY, CHICKEN, TOUR); `flagsTypes.ts` the item type and its error.
- `flagsHelp.ts`, `flagsBackupKeys.ts`: Command help loads with FLAGS, while the backup key list lets the PC list FLAGS.BAK without loading flag handlers or the achievement catalog.
- `flagsBackupStore.ts`: Current FLAGS.BAK reads and a conditional write in one IndexedDB transaction, shared across tabs; backup decisions wait for commit.
- `roomFix.ts`, `roomFixItems.ts`, `roomFixText.ts`: ROOMFIX.EXE, putting the room's small remembered states back, and its FILE_ID.DIZ and ROOMFIX.DOC for the Warez area's ROOMFIX.ZIP.
- `fastPlay.ts`, `fastPlayText.ts`: FASTPLAY.EXE, the first-run setup policy.
- `reggie.ts`, `reggieText.ts`: REGGIE.EXE, who the rubber chicken is.
- `dosUi.ts`: the look of a 1994 shareware utility in text mode, shared by several.
- `deskFiles.ts`, `pcExtras.ts`: files and changes the BBS and GMCRACK add to the PC's C: drive.

Must not: import anything under `src/desk/`. The PC is shared with `dos.html`, and `dosPage/boundary.test.ts` walks every import reachable from `retro/computer.ts` and fails on a path into `desk/`.

FLAGS stops before changing progress if its automatic backup cannot be written. `/BACKUP` refuses an existing FLAGS.BAK; `/BACKUP /FORCE` explicitly replaces it. An unusable existing file also stops automatic backup until it is explicitly replaced or deleted. Reads for FLAGS, restore and directory listings use current storage. A failed read stops the command with a retry message instead of treating the file as absent. Backup failures and refusals also appear in the DOS page’s live status line or the desk’s notices.

Snapshot preparation also stops on an unreadable input. `project/storage.ts`'s `readSaveData` reuses the storage request's rejection path; `loadSaveData` retains its empty fallback for play. `achievements/store.ts`'s `snapshotAchievements` waits for pending writes and reads current storage before merging this tab's record, so a cached fallback cannot hide persisted badges. Courier snapshots retain visit-only changes and throw on unreadable storage.

Tests: `fastPlay.test.ts`, `flags.test.ts`, `flagsBackup.test.ts`, `flagsBackup.tabRace.browser.test.ts` (two same-origin tabs, transaction commit and read failures), `flagsBackup.quotaAbort.browser.test.ts` (quota aborts), `flagsBackup.notice.browser.test.ts` (DOS prompt and screen reader notices), `flagsBackup.snapshot.browser.test.ts` (real snapshot input failures and restore), `patchingText.test.ts`, `playHackDisk.test.ts`, `playHackGroups.test.ts`, `reggie.test.ts`, `roomFix.test.ts`.

Check: `cd web && npx vitest run src/retro/hacks`.
