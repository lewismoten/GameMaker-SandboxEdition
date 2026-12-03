# `project/`: a game's files

Part of the [source map](../README.md).

The editor throws the shared class in `readOnlyError.ts` when a look-only game refuses a change. The global error watcher recognizes that class because the editor already explains the refusal.

Portable `GameFiles` and 8.3 names belong to the [engine package](../../packages/engine/README.md) (`src/core/gameFiles.ts`). ZIP, game packs, import scanning, leftovers and customized-player recovery belong to the [archives package](../../packages/archives/README.md) (`src/project/`). Below, `gamePack.ts`, `zip.ts`, `importScan.ts`, `importLeftovers.ts`, `importPlayer.ts` and `extensionNames.ts` refer to the archives package; `gameFiles.ts` refers to the engine package. The other filenames refer to this folder's site integration.

A game's files (`files.ts`: the public facade and local file loading; `catalogFiles.ts`: catalog types, loading and hydration; `hostedFiles.ts`: hosted transport and shared caches),
streaming a hosted game (`streamGame.ts`, from its pack, `gamePack.ts`), IndexedDB storage
(`storage.ts`; `recentlyDeleted.ts` keeps a deleted game for 7 days in a database of its own so it can be restored exactly, with a small metadata store for listings, an expiry index and direct lookup of the saved record; `recover.ts` reads a damaged stored project, keeps the intact files and lists what storage broke, and `loadProject(id, { keepCopy: true })`, called only when the editor opens the game, keeps each distinct damaged save before opening it for editing; each backup ID adds one or more `~damaged` suffixes to the original ID; `damagedCopies.ts` says when such a copy holds nothing its original lacks, so the home page's start-up clean-up can let it go, and `listProjects` leaves the copies out for the "Damaged copies…" dialog), the Optimize tool's checkpoints (`checkpoint.ts`: a list of stamps of the game, each stored as a delta from the one before and optionally tagged as a release, kept in its stored record, never exported; a backup carries them unless shallow), zip (`zip.ts`), the health check (`health.ts`), importing an exported page
(`importPage.ts`), finding the games in what an import was given, in folders and zips (zips
inside zips too) by their .gam files, and reading the picked ones again (`importScan.ts`; the same game found
twice, its .gam files byte for byte, is listed once, the copy with the most files, and the editor's import says
where the others were; a test
.gam missing files beside a whole game in the same zip is a leftover, left unticked:
`importLeftovers.ts`), when each of your games was last played or opened, for the home page's
"Continue where you left off" (`projectUse.ts`), a
folder's own hand-edited player read into DOS player patches, its renamed
extensions mapped back (`importPlayer.ts`; the names inside its files are rewritten by
`extensionNames.ts`, which the DOS export uses the other way), and the editor-only companion file (`companion.ts`, which also holds release notes by game version, the author's `gameVersion` and the `showVersion` switch, with `composeFiles.ts` stamping that version on a copy of the menu picture for Play and Export,
never exported).

`importScan.ts` and `importPlayer.ts` use the portable `gameFiles.ts` container directly;
archive consumers can reuse them without loading the site's catalog or UI.

`sceneArrivals.ts` checks scene entrances for the board, Level check, and printable Level Maps.

DOS scene descriptions remain byte strings. Use the engine's `gameTitle` for an externally
displayed game name (CP437 decoding and menu-frame trimming), and `fromCp437` for other DOS
labels without stripping their box drawing. Do not decode Unicode companion fields or sender
names again. `importedTitle.ts` repairs only a stored name exactly matching the main `.GAM`'s
old raw or decoded-but-framed description. Listings and loads persist that name-only repair
in the read transaction; chosen names, timestamps, companion fields, checkpoints, DOS bytes
and damaged backup copies stay unchanged. An already repaired name needs no further write.

- The secret games (`secretGames.ts`; `catalogWatch.ts` keeps the listings live when one is
  revealed or hidden).
- The Starters, small games that each show one idea (`starter.ts`: about.json `"series": "starter"`, not
  counted as Sandbox games), the graduations that follow each stage of them (`ceremonies.ts`: pure rules for a
  stage's padlock, open and earned states and the desk frame's level; the games are `games/graduation-*`), and the Bard of Bizarre's collections (`bizarre.ts`), a game's title as boxes print it
  (`gameTitle.ts`), its DOS folder name (`dosDir.ts`) and what a 1990s buyer asked first:
  floppies, hard disk and download time (`diskFacts.ts`).
- The Starters' course grades (`grades.ts`: every Starter is a course, the best result ever is its grade, a retake can only raise it; pure rules, `ceremonies.ts` adds the stages and the GPA) and which hero leads each Starter (`starterHeroes.ts`, from about.json `"hero"`; a Starter added later waits in `ADDED_LATER` so no other game's hero changes).
- The Specials, limited-time games (`special.ts`: about.json `"series": "special"`, listed only while their window is open or this browser kept them; windows in `specials/registry.ts`).
- `scenePalette.ts`: the palette a file is shown with, from the game's scenes. The editor's Project and the Assistant's render tools (and the MCP server) share it, so all see the same picture.
- A game's version, "major.minor" (`gameVersion.ts`): `games/<id>/about.json` `"version"`, which the
  catalog carries; the home page's byline, the manual cover and the box back's small print show it.
- `saveData/` reads and writes a game's saves, high scores and save backups, shared by the web's
  Saves & scores and the desk's SAVEHACK and BACKUP.

Built catalogs use one DOS distribution ZIP per game. `hostedFiles.ts` shares that download between readers; lazy `hostedZip.ts` uses the archives SDK to recover native filenames and customized-player extensions (a zip whose player .exe is the CD's own skips that step; and `peekGameFile` reads a file straight from the zip's entries, inflating only the entries asked for and sharing the one download with the pack that follows, so the home page telling whether a game has a demo never fetches the play page's 118 kB chunk; readers that want a few files of a game whose box isn't open (the desk's boxes and mugs, magazine shots, the cast, tour and library sounds) peek too; peeked zips are kept up to the same 24 MB budget as other files; it falls back to the full read when the zip has no such file or the requested DOS name matches multiple entries; `hostedZip.test.ts`). The editor and player read the same archive. ZIP failures never fan out into requests for missing loose files. In dev the server may answer an archive with 202 while its worker builds it; `archiveWait.ts` (`fetchArchive`) retries 2, 4, 8, 16, then every 30 s at most and shows an aria-live polite "Preparing … (still building)" note. Legacy external GMPK/loose-file catalogs remain readable; Vite and production use ZIPs.

A built site ships each Starter's ZIP split (catalog `parts`): `zipParts.ts` is the format (a `.zpart` file with what only that ZIP has, plus `games/shared/<hash>.bin` for stored entry data two or more ZIPs share, such as the DOS player) and joins the pieces back into the same bytes; `sharedZip.ts` (`fetchGameZip`) fetches and joins them, checking each shared piece's SHA-256 against its name, and is how `files.ts` and the DOS download read any game's ZIP (a whole one goes through `fetchArchive` as before). The build splits them in `scripts/zipShare.ts`. Tests: `zipParts.test.ts` (with damaged headers from `fixtures/malformed/`, described in its README), `sharedZip.test.ts`, `scripts/zipShare.test.ts` (every Starter joins back byte for byte).

See [game distributions](../../../docs/game-distributions.md) for permanent URLs, DOS 8.3 filenames, archive contents and cache updates.
