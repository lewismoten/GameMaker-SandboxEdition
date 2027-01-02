# Notice and credits

## A derivative work of RSD Game-Maker

This repository is a **modified fork** of the source code of _Game-Maker_, the game
construction kit produced from 1991 to 1995 by Recreational Software Designs (RSD) of
Amherst, New Hampshire. It was sold by direct mail in the US by KD Software (RSD also made a
distribution deal with GameLynk), in the UK as _Captain GameMaker_ by Screen Entertainment,
and worldwide on CD-ROM by Microforum, as [Wikipedia](https://en.wikipedia.org/wiki/Game-Maker) ([Archived Wikipedia article on Game-Maker](https://web.archive.org/web/20261116130812/https://en.wikipedia.org/wiki/Game-Maker))
records. Game-Maker was created by
G. Andrew (Andy) Stone with G. Oliver Stone, Oliver Stone Jr. and Joan Stone. Today it is
usually called **RSD Game-Maker**, to tell it apart from later, unrelated products with
similar names; this repository does the same.

On 12 July 2014 Andy Stone, Game-Maker's original programmer, published the source code,
the CD image and an installed copy on GitHub under the **MIT License**
([gandrewstone/GameMaker](https://github.com/gandrewstone/GameMaker) ([Archived original Game-Maker source repository](https://web.archive.org/web/20260612183225/https://github.com/gandrewstone/GameMaker))). This fork keeps
that history and that license. Everything added here (the browser version in `web/`, the
"1994 desk", the Sandbox Software and Bard of Bizarre games in `games/`, and the Mac,
Windows and Linux players in `mac/`, `win/` and `linux/`) is released under the same MIT
License, except the Bard of Bizarre voice clips, which are for personal, non-commercial use only
(see "The Bard of Bizarre recordings"); see [LICENSE](LICENSE), whose original copyright notice
is kept unchanged as the license requires.

The MIT License covers the Stones' source and this fork's own code and content. It is not a
grant from the authors of other people's work that happens to sit in the same repository or on
the CD image: the shareware and sample games by other authors, the CD's pictures and
animations, its bundled tools, and the third-party items listed below stay under their own
authors' rights and terms (see "The sample and shareware games on the CD" and the third-party
sections). Games a visitor imports are likewise their authors' own and are kept apart from this
project's catalog. This is a plain statement of how the files are labeled, not legal advice.

## The name: Game-Maker: Sandbox Edition

To keep this fork from being mistaken for RSD's own release, it goes by **Game-Maker:
Sandbox Edition** (short: _Game-Maker SE_), after the Sandbox BBS Lewis ran in Pittsburgh in
the 1990s. It is based on RSD Game-Maker 3.0 and keeps its file formats, but it is not the same
program, and the pieces it draws are its own:

- the **Owner's Guide** on the desk is a new guide written for this edition, not the manual
  RSD shipped;
- the **Game-Maker box** and **CD** on the desk are this edition's own designs, marked
  "Sandbox Edition", not photographs or copies of the original box and disc;
- the DOS **Game-Maker** you run on the desk is a recreation drawn to look like the original,
  rebuilt in TypeScript from its source on a simulated PC; no DOS or x86 code runs.

Refer to this project as _Game-Maker: Sandbox Edition_ (https://github.com/lewismoten/GameMaker-SandboxEdition ([Archived Game-Maker Sandbox Edition repository](https://web.archive.org/web/20261104181935/https://github.com/lewismoten/GameMaker-SandboxEdition)))
and to the original as _RSD Game-Maker 3.0_ (Game-Maker 3.0 by Recreational Software Designs)
(https://github.com/gandrewstone/GameMaker).

## Why a web version

When he released the code, Andy Stone said that people were free to use it as they liked,
but that "if there is interest in preserving the old games you guys made then porting
Game-Maker to modern OSes is the first step"
([Wikipedia: Game-Maker](https://en.wikipedia.org/wiki/Game-Maker)). Running it in a web
browser seemed the simplest way to reach every modern operating system at once: Windows,
macOS, Linux, Chromebooks, tablets and phones, with nothing to install.

The port's focus is **the original file formats**. Game-Maker: Sandbox Edition reads and writes
`.GAM`, `.MAP`, `.BBL`/`.MBL`/`.CBL`, `.MON`, `.CHR`, `.PAL`, `.SND`, `.REC` and the rest
byte for byte, so a game made in the browser today still loads in the original DOS
RSD Game-Maker and plays on original hardware or in a DOS emulator such as DOSBox, and an old
game folder opens in the browser unchanged.

## Credits

- OpenAI Codex (GPT-6) profiled Level Map layout, reduced padding and wrap-reach processing costs, and added geometry regression tests.
- OpenAI Codex (GPT-6.1 Terra) warned before replacing a stamp with a duplicate name and added regression coverage.
- Claude Fable 5.2 found that renaming a map stamp could create a duplicate name without warning. OpenAI Codex (GPT-6) added the rename confirmation and regression tests.
- OpenAI Codex (GPT-6.1 Terra) rendered the Parts library tile preview and updated its display. The preview (`web/public/editor/parts-library.png`) shows the first 40 background blocks of RSD's CD parts library (`cd/gameware/library/objects.bbl` with its `default.pal`), unaltered; the blocks are RSD's, not this fork's.

- OpenAI Codex (GPT-6.1 Sol) restored nightly clip selection from the last passing develop revision, preserved bounded Vitest summaries, and added regression fixtures and documentation, building on the Hermes Agent/OpenAI Codex GPT-6.1 Sol nightly runner and saved patch.

- OpenAI Codex (GPT-6.1 Sol) fixed PC settings rollback notifications, GMCRACK read-only commands with unavailable storage, and registration save-result reporting, and added regression tests.

- Claude Opus 5.5 (Anthropic) made the Level check explorer treat a solid monster that is gone as a new place in its ordinary search and wrote its bounded Who Wins? scene 3 regression test.
- Claude Opus 5.5 (Anthropic) returned “How I built this” (`docs/agents/how-i-built-this.md`) to the first person and added how the synced mailbox works, the key-share and slower-hands checks, and the game version check.
- OpenAI Codex (GPT-6.1 Sol) refreshed the build-method write-up (`docs/agents/how-i-built-this.md`) with factual wording, the feature-branch merge flow, the Mac and Kaylee's synced mailbox, human bot timing, byte-identical rebuilds and AI credit requirements.
- OpenAI Codex (gpt-6.2-astra) fixed the Level check's exact exit search budget and its reporting of unfinished searches, and added regression tests (Q1644).
- Claude Opus 5.5 (Anthropic) added a 12-tick jump hold to the Level check explorer and ranked routes to exits by distance around permanent walls (commit 3a1830c3f).
- OpenAI Codex (GPT-6.1 Sol) enabled exit guidance in the map editor's Level check worker request and wrote its bounded-search regression test (Q1640).
- Claude Opus 5.5 (Anthropic) made saving a map stamp under an existing name replace that stamp after a confirmation, and wrote its regression tests.
- OpenAI Codex (GPT-6.1 Sol) added a bounded held-jump replay regression test for Lightning scene 3 (Q1642).
- OpenAI Codex (GPT-6.2 Astra) separated scene file reference traversal from editor usage summaries and consolidated editor undo and redo shortcuts.
- Claude Opus 5.5 (Anthropic) expanded “How I built this” (`docs/agents/how-i-built-this.md`) with notes on worktrees, the agent mailbox, two machines and the game checks, and corrected its claims about what those checks run.
- OpenAI Codex (GPT-6.1 Terra) fixed and tested ZIP decompression cancellation reasons.
- OpenAI Codex (GPT-6.1 Terra) fixed and tested the Maelstrom boulder hurt-lock in Maximus.
- OpenAI Codex (GPT-6.1 Terra) corrected the Maximus credits and its hurt-lock test registration.
- OpenAI Codex (GPT-6.2 Astra) fixed and tested the Library loading every walkthrough to show its duration.
- Claude Opus 5.5 (Anthropic) corrected the Programmer’s Guide’s PLAYGAME.C line links for the monster wall checks.
- OpenAI Codex (GPT-6.1 Terra) removed unused Linux and Windows download option exports.
- OpenAI Codex (GPT-6.1 Sol) fixed the Programmer’s Guide’s print contrast in dark mode and added its browser regression test.
- OpenAI Codex (GPT-6.2 Astra) measured and fixed the Save first file name field’s contrast and added its regression test.
- OpenAI Codex (GPT-6.2 Astra) fixed and tested the New game notice that keeps both the missing opening and missing first level readable.
- OpenAI Codex (GPT-6.1 Terra) fixed scratch-build performance traces for the no-game player and added regression tests.
- OpenAI Codex (GPT-6.1-sol) fixed the BBS GIF Gallery's early full progress bar, added its regression test, and restored the picture download comment (Q1117/Q1118).
- OpenAI Codex (GPT-6.2-astra) fixed and tested holding Enter to open Recently deleted (Q1115).
- OpenAI Codex (GPT-6.1 Terra) corrected Graduation manuals and the Ultimate Owner's Guide ad, and added a manual continuity check.
- OpenAI Codex (GPT-6.1 Terra) corrected the Programmer’s Guide description of monster wall checks.
- OpenAI Codex (gpt-6.2-astra) corrected game credits and dates in play-page metadata and extended the catalog-wide structured data test.
- OpenAI Codex (GPT-6.2 Astra) measured and corrected contrast on slide show filenames, map link markers, the desk keyboard's QUIT label, and player controls over game graphics.
- OpenAI Codex (GPT-6.2 Astra) revised desk progress messages, the music-box credit, download inventories and release notes, and tested the desk inspector, offline backups and build progress totals.
- Claude (Anthropic: Opus 5.5, claude-opus-5-5) fixed Cancel/close during a backup restore leaving the project changed with no Restored dialog, fixed Cancel during a backup download still saving the file, made the import dialog's progress bar start indeterminate instead of a misleading 0% bar, and verified each fix with a headless Chromium probe.
- OpenAI Codex (gpt-6.2-astra) deferred blank-file templates in the DOS Game-Maker menu and added its loading regression test.
- OpenAI Codex (gpt-6.1-terra) found that release fragment checks missed tab-delimited headings after a bare carriage return. OpenAI Codex (gpt-6.2-astra) fixed the check and added the regression test (Q720).
- OpenAI Codex (gpt-6.1-terra) fixed release fragment bare-CR scanning and wrote regression tests (Q719).
- OpenAI Codex (gpt-6.1-terra) added a conditional scroll cue to the Pi remote keyboard.
- OpenAI Codex (GPT-6.2 Astra) shared the games’ scanline polygon fill in the tools package and wrote its regression tests and documentation.
- OpenAI Codex (GPT-6.1 Terra) moved the shared path interpolation helper into the tools package and checked its callers.
- OpenAI Codex (gpt-6.1-terra) added an empty-path error contract and regression test for the shared path interpolation helper (Q708).
- OpenAI Codex (GPT-6.1 Sol) clarified the editor’s game file labels and sequence counter descriptions.
- OpenAI Codex (GPT-6.1 Sol) shortened polling waits in DOS performance trace and legacy preview regression tests and refreshed the local-only slow-test list.
- OpenAI Codex (GPT-6.1 Sol) identified slow disk-plan and scene-generator fixtures and reduced the scene-generator fixture. OpenAI Codex (GPT-6.1 Terra) reduced the disk-plan fixture.
- OpenAI Codex (GPT-6.2 Astra) found the known-size worker matching error. OpenAI Codex (gpt-6.1-terra) fixed known-size worker matching in DOS performance traces so a known-size entry resolves within its timing interval before the remaining sizes are checked for ambiguity, and wrote the Chromium regression test (Q701).
- OpenAI Codex (GPT-6.2 Astra) identified the gaps in worker and redirect test coverage. OpenAI Codex (gpt-6.1-terra) wrote Chromium regression tests for DOS performance trace worker grouping, cleared-timings retention, and redirect-alongside-worker accounting (Q702).
- OpenAI Codex (gpt-6.2-astra) fixed worker timing attribution in DOS performance traces and wrote the Chromium regression tests for navigation, cleared timings, and overlapping requests (Q698–Q699).
- OpenAI Codex (GPT-6.1 Terra) found the failure on repeated worker scripts with different compressed sizes. OpenAI Codex (gpt-6.2-astra) fixed DOS performance trace accounting for repeated worker scripts with different compressed sizes and wrote the Chromium regression test (Q697).
- OpenAI Codex (gpt-6.2-astra) fixed DOS performance trace accounting for blocked frames and dedicated workers, preserved HTTP status in blocked-request diagnostics, corrected network-change retries, and wrote the regression tests (Q693–Q696).
- OpenAI Codex (gpt-6.2-astra) fixed how DOS performance traces handle missing child frames, tested error reporting during navigation, and updated the trace documentation (Q690–Q692).
- OpenAI Codex (GPT-6.1 Sol) fixed delayed DOS document HTTP error reporting in performance traces and wrote the pending-navigation regression test (Q688).
- OpenAI Codex (GPT-6.1 Sol) fixed performance trace redirect accounting, missing-document failures and module MIME diagnostics, and wrote regression tests (Q685–Q687).
- OpenAI Codex (GPT-6.1 Sol) fixed DOS performance traces accepting malformed catalogs and waiting for missing gallery hooks, and wrote their regression tests (Q683, Q684).
- OpenAI Codex (GPT-6.2 Astra) fixed DOS performance trace gallery accounting, HTTP status handling and guide timeout diagnostics, and wrote their regression tests (Q680–Q682).
- OpenAI Codex (GPT-6.1 Sol) fixed DOS performance traces accepting the guide's loading placeholder and hiding failed lazy imports, and wrote the readiness regression tests (Q677, Q678).
- OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, reconciled the Credits page with the existing LittleFS firmware notices and recorded AI tool and model contributions.
- OpenAI Codex (gpt-6.1-sol) added collection-tab regression coverage for Space activation after focusing a previously activated tab without selecting it (Q662).
- OpenAI Codex (gpt-6.2-astra) found and fixed the CRT scrolling out of view when opening the function keys on narrow landscape phones and extended the Chromium regression test (Q674).
- OpenAI Codex (gpt-6.2-astra) found the clipped corners of the illustrated keyboard on landscape phones, adjusted the board width, and wrote the Chromium hit-test regression (Q675).
- OpenAI Codex (gpt-6.2-astra) fixed the desk keyboard layout on landscape phones and wrote the powered-on CRT regression test (Q667).
- OpenAI Codex (gpt-6.2-astra) fixed undersized printed keyboard labels on short phone screens and added a Chromium regression test for their rendered height and spacing (Q666).
- OpenAI Codex (gpt-6.1-sol) fixed opposite sound-card notes remaining open across desk layout changes and wrote the Chromium regression tests (Q668).
- OpenAI Codex (GPT-6.1 Sol) fixed search collection shortcuts stealing focus and canceling held Space presses after a catalog read, and wrote the Chromium regression tests (Q671).
- OpenAI Codex (GPT-6.1 Sol) fixed late catalog reads moving collection-tab focus and canceling held Space presses, and wrote the Chromium regression tests (Q663).
- OpenAI Codex (GPT-6.1 Sol) fixed the direction pad overlapping system keys in short editor players and wrote Chromium regression tests (Q669).
- OpenAI Codex (GPT-6.1 Terra) fixed overlapping phone player controls and wrote browser regression tests (Q670).
- OpenAI Codex (gpt-6.1-sol) and Claude Sonnet 4.5 fixed overlapping controls in short editor players, positioned the desk sound-card note clear of phone keys, and extended the phone keyboard layout to landscape, with browser verification.
- OpenAI Codex (GPT-6.1 Sol) strengthened the held-Space collection-tab activation regression test and verified its detach/reinsert negative control (Q660).
- OpenAI Codex (GPT-6.1 Sol) preserved collection tab focus while the home catalog loads and wrote the Chromium regression tests (Q659).
- OpenAI Codex (gpt-6.2-astra) fixed repeated launcher activations opening two Recently deleted dialogs and wrote the Chromium regression test (Q652).
- OpenAI Codex (gpt-6.2-astra) fixed recovery after a reload interrupts a Recently deleted restore and wrote the Chromium regression tests (Q650).
- OpenAI Codex (gpt-6.2-astra) fixed short drags off a Restore button still restoring the game and wrote the Chromium regression test (Q647).
- OpenAI Codex (gpt-6.2-astra) wrote the Chromium regression test for moving within a held Restore button before another restore shifts its row (Q648).
- OpenAI Codex (gpt-6.2-astra) fixed the stale Restore button after reopening Recently deleted and wrote the Chromium regression test (Q649).
- OpenAI Codex (gpt-6.2-astra) fixed duplicate restores of the same game after reopening Recently deleted and wrote the Chromium regression test (Q653).
- OpenAI Codex (gpt-6.2-astra) fixed small mouse moves canceling a held Restore press after Recently deleted recenters and wrote the Chromium regression test (Q656).
- OpenAI Codex (GPT-6.1 Sol) fixed scrolling Recently deleted leaving a Restore press active after its button moves away and wrote the Chromium regression test (Q657).
- OpenAI Codex (gpt-6.2-astra) fixed focus returning to the restored game after closing a reopened Recently deleted dialog and wrote the Chromium regression tests (Q654).
- OpenAI Codex (GPT-6.1 Sol) fixed canceled touch drags still restoring games in Recently deleted and wrote the Chromium regression test (Q655).
- OpenAI Codex (GPT-6.1 Sol) preserved game tile More-button focus after a pending restore and wrote the Chromium regression tests (Q646).
- OpenAI Codex (GPT-6.1 Terra) fixed import control focus after a pending restore and wrote the Chromium regression tests (Q645).
- OpenAI Codex (gpt-6.1-sol) found the library tab selection race. OpenAI Codex (gpt-6.2-astra) fixed it and wrote the Chromium regression tests (Q641).
- OpenAI Codex (gpt-6.1-sol) found that a pending restore could drop focus from a library tile or collection tab. OpenAI Codex (gpt-6.2-astra) fixed it and wrote the Chromium regression tests (Q642).
- OpenAI Codex (gpt-6.2-astra) found and fixed the Recently deleted Restore button activating after a drag away and wrote the Chromium regression tests (Q643).
- OpenAI Codex (GPT-6.1 Sol) fixed stationary mouse releases losing Recently deleted Restore clicks when another restore recenters the dialog and extended the production-styled Chromium regression tests (Q639).
- OpenAI Codex (GPT-6.1 Sol) fixed keyboard focus after closing Recently deleted during a pending restore and wrote the Chromium regression tests (Q640).
- OpenAI Codex (gpt-6.2-astra) preserved in-progress Space presses and mouse clicks on Recently deleted Restore buttons during redraws and wrote the Chromium regression tests (Q636).
- OpenAI Codex (gpt-6.1-sol) found and fixed focus moving to an unrelated Restore button when another tab restores the focused game and wrote the Chromium regression tests (Q635).
- OpenAI Codex (gpt-6.2-astra) found and fixed the focus shift after clicking the Recently deleted heading during a restore and wrote the Chromium regression tests (Q634).
- OpenAI Codex (gpt-6.1-sol) preserved keyboard focus across Recently deleted restore redraws and moved focus to Close when Empty now becomes disabled, with Chromium regression tests (Q632/Q633).
- OpenAI Codex (GPT-6.2-astra) fixed repeated Enter clicks on the same Restore button in Recently deleted and extended the Chromium regression test (Q631).
- OpenAI Codex (GPT-6.2-astra) preserved focus moved by the user during Recently deleted restores and wrote the Chromium regression tests (Q630).
- OpenAI Codex (GPT-6.2-astra) guarded Recently deleted against a held Enter restoring another game or closing the dialog and wrote the Chromium regression test (Q629).
- OpenAI Codex (GPT-6.2 Astra) fixed keyboard focus after restoring games in Recently deleted and wrote the Chromium regression tests (Q628).
- OpenAI Codex (GPT-6.2 Astra) extended the Chromium checks for the Library TV and Guide spine and for keyboard focus in the player’s speed picker.
- OpenAI Codex (GPT-6.2-astra) fixed missing slide show and backdrop owners in the editor's rename and delete warnings and wrote the owner-count and playback regression tests (Q623).
- OpenAI Codex (GPT-6.2 Astra) fixed phantom picture counts from cyclic slide show backdrop references and added playback and converging-path regression tests (Q624).
- OpenAI Codex (gpt-6.2-astra) fixed the editor's handling of slide show filename extensions in scene usage counts and tested those counts against player requests (Q622).
- OpenAI Codex (GPT-6.1 Sol) fixed repeated container parsing, nested picture reachability and CD filename aliases in editor scene usage counts and wrote the regression tests.
- OpenAI Codex (gpt-6.1-sol) added indirect scene usage counts through slide shows and backdrops in the editor and wrote the regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed ambiguous FLAGS backup date labels for BC years and added listing and restore receipt regression tests (Q615).
- OpenAI Codex (gpt-6.1-sol) fixed earned badge checks for restored Unix epoch unlock dates and extended the FLAGS and achievements regression tests (Q614).
- OpenAI Codex (gpt-6.2-astra) fixed the missing FLAGS backup announcement on restore and extended the Chromium accessibility regression test (Q608).
- OpenAI Codex (gpt-6.2-astra) fixed badge cards and details for restored unlock dates outside the supported range and added a Chromium regression test (Q612).
- OpenAI Codex (gpt-6.2-astra) fixed FLAGS accepting an out-of-range achievement reset date and tested that a refused restore preserves local progress (Q613).
- OpenAI Codex (gpt-6.2-astra) found and fixed clipped FLAGS backup notices at enlarged text sizes on phones and extended the Chromium regression test (Q607).
- OpenAI Codex (gpt-6.2-astra) found and fixed a second tab overwriting a restored BBS caller and wrote the two-tab Chromium regression test (Q610).
- OpenAI Codex (gpt-6.1-sol) fixed FLAGS backup date labels for out-of-range timestamps and wrote the bill and badge restore regression tests (Q606).
- OpenAI Codex (gpt-6.1-sol) fixed FLAGS reporting success and clearing related BBS state after a refused caller reset and wrote the refusal and retry regression test (Q611).
- OpenAI Codex (gpt-6.1-sol) made unreadable FLAGS backup recovery advice accessible and extended the Chromium accessibility-tree regression tests (Q605).
- OpenAI Codex (gpt-6.1-sol) made FLAGS report a failed achievement restore instead of a false success (Q604).
- OpenAI Codex (gpt-6.1-sol) fixed a desk-tour BBS caller leak into the visitor's real record (Q609).
- OpenAI Codex (gpt-6.2-astra) fixed FLAGS accepting malformed backup fields and wrote the restore and mutation regression tests (Q603).
- OpenAI Codex (gpt-6.2-astra) fixed FLAGS backups for visit-only BBS caller records and wrote the Chromium regression tests (Q598).
- OpenAI Codex (gpt-6.1-sol) rejected malformed FLAGS backup local arrays and wrote the restore and mutation regression tests (Q596).
- OpenAI Codex (gpt-6.1-sol) fixed FLAGS restore reporting success after localStorage write failures and wrote the partial-restore and retry regression tests (Q597).
- OpenAI Codex (gpt-6.2-astra) made FLAGS backup failures and refusals accessible and wrote the Chromium announcement regression test (Q599).
- OpenAI Codex (gpt-6.2-astra) fixed clipped FLAGS backup notices on phones and tested the recovery instructions in touch Chromium (Q602).
- OpenAI Codex (gpt-6.1-sol) fixed DOS file deletion failures ending the command prompt and wrote the Chromium regression test (Q595).
- OpenAI Codex (GPT-6.1 Sol) fixed FLAGS backup saves resolving before IndexedDB transactions commit and wrote the Chromium quota-abort regression tests.
- OpenAI Codex (GPT-6.1 Sol) fixed FLAGS.BAK checks across tabs, preserved backup read failures, and added IndexedDB regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed FLAGS backup write failures and accidental backup replacement and wrote the regression tests.
- OpenAI Codex (GPT-6.1 Sol) tested FLAGS recovery after a failed backup and a refused replacement, and corrected the setup timing in the two-tab restore test.
- OpenAI Codex (gpt-6.2-astra) corrected the map picture dialog’s description of an incomplete exploration.
- OpenAI Codex (gpt-6.2-astra) fixed backup selection for saved collection progress and added browser tests for restore and dialog privacy.
- OpenAI Codex (GPT-6.1 Sol) removed undiscovered collection details from the backup dialog’s help.
- OpenAI Codex (GPT-6.2 Astra) wrote the decision records for release-note fragments, Pocket firmware downloads and per-file offline copies.
- OpenAI Codex (GPT-6) revised the contributor decision records on DOS compatibility, editor backups, Actions minutes, catalog listings, release notes, Pocket firmware and offline copies, and traced their references to the implementation.
- OpenAI Codex (GPT-6.2 Astra) updated the contributor guide’s worktree, verification, release note, and credit instructions.
- Claude Opus 5.5 brought the contributor guide’s typecheck, verify:changed, game check and commit trailer instructions up to date.
- OpenAI Codex (GPT-6.1 Terra) fixed the Playing Guide dev route and added regression tests.
- OpenAI Codex (GPT-6.1 Terra) fixed magazine issue links and Guide topic links and added regression tests.
- OpenAI Codex (GPT-6.2 Astra) corrected the editor tour’s backup instructions, the TURBO BUTTON Games shelf caption and the disk box divider documentation, documented the speaker waves and graduation plaques, and added source and test headers.
- OpenAI Codex (gpt-6.2-astra) measured the disk box search help over the desk artwork, fixed its phone layout and added the browser regression check.
- OpenAI Codex (GPT-6.1 Sol) documented the ZIP reader fixtures, the editor’s import confirmations and what the Guide’s backup instructions cover.
- OpenAI Codex (GPT-6.1 Sol) fixed CP437 text corruption after editing loaded DOS strings and wrote the shared reader and writer regression tests.
- OpenAI Codex (GPT-6.2 Astra) wrote the generated-game round-trip tests and identified the CP437 title edit regression.
- OpenAI Codex (GPT-6.2 Astra) added seeded round trips for high scores, GIF pictures, and PCM voices, and fixed sample edits changing untouched PCM bytes.
- OpenAI Codex (GPT-6.1 Sol) documented game-art splits and check helpers, corrected collection and file-order descriptions in the web guides, updated offline-copy descriptions in the source map, Guide and NO CARRIER, and corrected the magazine screenshot retake instructions.
- OpenAI Codex (GPT-6.1 Sol) separated hidden red-film artwork, shared color measurements and viewing controls without changing their rendering, and corrected the Assistant chat's contributor documentation.
- OpenAI Codex (gpt-6.1-sol) corrected wrapped-map row and column reports to preserve separate visible runs and wrote the camera-wrap and cropped-view regression tests.
- OpenAI Codex (GPT-6) corrected wrapped-map timer visibility checks, added validation for off-map starting cells, and tested scrolling, cropped meters and meters spanning map edges.
- OpenAI Codex (GPT-6.1 Sol) deferred game box contents until after the desk viewer paints and added loading lifecycle regression tests.
- OpenAI Codex (GPT-6.2 Astra) traced delayed tour achievement awards, fixed their attribution, and added the tour and idle-demo regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed legacy stream scheduling slots retained by stalled loose requests after a pack supplies their files and wrote the slot-accounting regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed OFFLINE.EXE's waiting-worker Retry loop with an explicit activation/reload key and wrote the real-worker and ordinary Retry regression tests.
- OpenAI Codex (GPT-6.1 Sol) found stale waiting-worker Reload actions in the offline dialog. OpenAI Codex (GPT-6.1 Terra) fixed the stale binding in the dialog and OFFLINE.EXE and wrote the browser regression test.
- OpenAI Codex (GPT-6.2 Astra) found the issues with Escape during offline checks, lean legacy previews, empty-pack cache eviction, and policy-blocked worker messages. OpenAI Codex (GPT-6.1 Sol) fixed them and wrote the regression tests.
- OpenAI Codex (GPT-6.2 Astra) found the offline Retry loop for an installed replacement worker. OpenAI Codex (GPT-6.1 Sol) fixed it, added an explicit activation/reload action, and wrote the browser regression tests.
- OpenAI Codex (GPT-6.2 Astra) found legacy file demands waiting indefinitely behind pending game packs. OpenAI Codex (GPT-6.1 Sol) bounded the wait while preserving shared archive readers and wrote the fallback and build-progress regression tests.
- OpenAI Codex (GPT-6.2 Astra) found stored legacy game packs discarded before delayed offline preview requests. OpenAI Codex (GPT-6.1 Sol) preserved the packs and wrote the budget regression tests.
- OpenAI Codex (GPT-6.2 Astra) found failures when reopening ZIP games already decoded in memory while offline. OpenAI Codex (GPT-6.1 Sol) fixed them and wrote regression tests for cached and missing ZIPs.
- OpenAI Codex (GPT-6.2 Astra) found accumulated update timers and duplicate resource caching after failed offline worker installations. OpenAI Codex (GPT-6.1 Sol) fixed them and wrote the retry regression tests.
- OpenAI Codex (GPT-6.2 Astra) found stale offline readiness after another tab removes or replaces the saved copy during worker activation. OpenAI Codex (GPT-6.1 Sol) fixed it and wrote the cross-tab browser regression tests.
- OpenAI Codex (GPT-6.1 Sol) kept keyboard focus inside the Play offline dialog while tier selection and worker retry refresh its controls, added regression checks, and enlarged the map generator’s block-editor link and Level Maps checkbox label targets.
- OpenAI Codex (GPT-6.2 Astra) found and fixed missing files when reopening cached game packs and wrote the GMPK and ZIP regression tests.
- OpenAI Codex (GPT-6.1 Terra) wrote the recorded-playback achievement regression test confirming the engine awards play-first during live play but not while replaying a recorded level.
- OpenAI Codex (GPT-6.2 Astra) updated that test to report replay errors after teardown and to stub the achievement store’s broadcast channel.
- OpenAI Codex (GPT-6.2 Astra) found the offline readiness error, fixed the worker check and added the browser regression test.
- OpenAI Codex (GPT-6.2 Astra) sped up the dungeon reachability and partial walkthrough regression tests.
- OpenAI Codex (GPT-6.1 Sol) corrected the Level check's shared-assets suggestion to describe scenes, including talk pages and cutscenes, and wrote its regression test.
- OpenAI Codex (GPT-6.1 Terra) corrected singular minute wording in FLAGS and wrote its regression test.
- OpenAI Codex (GPT-6.1 Sol) investigated replay audit mismatches, corrected five native demo scene expectations, and wrote the regression test using the unchanged recordings.
- OpenAI Codex (GPT-6.2 Astra) added the native demo movement and landmark checks and their regression tests. OpenAI Codex (GPT-6) corrected the sampling on scene links and Escape, required arrival from the entrance side, and tested all three cases, and wrote regression tests for passive falls and walks at the exact landmark columns.
- OpenAI Codex (gpt-6.2-astra) fixed trinket cleanup for obsolete hard links and wrote the filesystem regression test.
- Claude (Sonnet 5.5) fixed the Quick open text excerpt so it is cropped and shown at 44x30 pixels and wrote the browser regression test.
- OpenAI Codex (GPT-6.2 Astra) reproduced the dialog audit failure during a page reload, fixed its retry and wrote the browser regression test.
- OpenAI Codex (GPT-6.2 Astra) removed a redundant wait for saved projects in the dialog audit.
- OpenAI Codex (GPT-6.2 Astra) connected the commented-title regression test to the browser title check used for every game page and added coverage for duplicate live titles.
- OpenAI Codex (GPT-6.2 Astra) reproduced the missed third sign in Title Demo, added the sign to the native replay audit, and tested the short and shipped recordings.
- OpenAI Codex (gpt-6.1-terra) fixed the color lesson foreground check and wrote its regression test.
- OpenAI Codex (GPT-6.2 Astra) fixed the Starter ZIP repeatability check and wrote the regression cases for missing parts.
- OpenAI Codex (gpt-6.2-astra) fixed the CD demo harness’s clock and browser-global cleanup and wrote its regression tests.
- OpenAI Codex (gpt-6.1-sol) completed the tools package’s mesh runtime entries and wrote the runtime and packed-package regression checks.

- OpenAI Codex (gpt-6.2-astra) fixed the black-light poster’s JPEG fallback and tested source selection for loaded and failed images.
- OpenAI Codex (gpt-6.2-astra) fixed and tested retries when a shelf box fails to render and navigation when the next box is unavailable.
- OpenAI Codex (GPT-6) aligned text thumbnail crops with whole glyph cells and wrote the edge-pixel regression test.
- OpenAI Codex (GPT-6.1 Sol) fixed courier storage-failure results and retry messages and wrote the regression tests.
- Claude Opus 5.5 (Anthropic) reviewed wrapping map views again: the link block picker now says its opposite edges meet in play, and Add an exit keeps its distance from a way in across a map edge, with a regression test.
- Claude Opus 5.5 (Anthropic) made Scoot’s departures, Call Scoot home, mail delivery and stamps report a failed save (in SCOOT.EXE, on the desk card and on BBS calls), and wrote the regression tests.
- OpenAI Codex (gpt-6.2-astra) added the release check for stale package versions in the web app, lockfile and credits, and wrote its regression test.
- OpenAI Codex (gpt-6.2-astra) kept the car name together in the two 3.4.0 release summaries and wrote their regression test.
- OpenAI Codex (gpt-6.2-astra) corrected the release version for The Mountain Moved Next Door and wrote its regression test.
- OpenAI Codex (GPT-6.2 Astra) corrected The Thank-You Parade's release note about the dusk street and wrote its regression test.
- OpenAI Codex (gpt-6.1-terra) fixed home search retry behavior and wrote its regression test.
- Claude Fable 5.2 found the stale scene-load figures and incomplete release note. OpenAI Codex (GPT-6.2 Astra) corrected both.
- OpenAI Codex (gpt-6.2-astra) clarified the earned catalog reveal in the contributor guide and wrote its regression test.
- OpenAI Codex (gpt-6.2-astra) found that the contributor guide's test-profile rule left the tin hearts out; Claude Sonnet 5.5 required both secret gates closed in test profiles and tightened the guidance test.
- A Claude review found that the desk DAST shots opened the tin hearts gate and that the guidance test let weakened wording through; Claude Opus 5.5 kept both gates closed in those shots, made the test match the whole rule and wrote the regression tests.
- OpenAI Codex (GPT-6.2 Astra) fixed Starter metadata parsing in the text-fit check and wrote its regression test.
- OpenAI Codex (gpt-6.2-astra) wrote the Stick Man Stars release note about leaving stars and its regression test.
- OpenAI Codex (gpt-6.1-sol) strengthened the Junior Lab phone case floor test across the exterior mesh and wrote its protrusion mutation fixture.
- OpenAI Codex (gpt-6.1-sol) capped scene disk charges at the DOS read sizes and wrote regression tests for padded files on scene entry and restore.
- OpenAI Codex (gpt-6.1-sol) fixed and tested saved imported-game tag filters after reload.
- OpenAI Codex (GPT-6) restricted the page accessibility audit's inline-link exception to running text and wrote the browser regression fixture.
- OpenAI Codex (gpt-6.2-astra) fixed and tested how the map editor selects a newly created monster in projects with multiple monster files.
- OpenAI Codex (GPT-6) fixed the Corner View title demo check's complete scene trail and captured error validation and wrote separate regression fixtures for errors, extra scenes, skipped scenes and unplayed keys.
- OpenAI Codex (gpt-6.1-sol) fixed archive replay origin detection and wrote the regression tests for timestamped deployments.
- OpenAI Codex (gpt-6.1-sol) fixed Road Tiles’ route continuity checks and wrote the regression tests.
- OpenAI Codex (gpt-6.2-astra) restored lists in the static magazine and wrote the cover disk regression test.
- OpenAI Codex (gpt-6.2-astra) fixed the Level check's count of successive pickup rewards and wrote the regression tests.
- OpenAI Codex (gpt-6.2-astra) wrote the browser regression test for Escape and focus in the DOS disk list.
- OpenAI Codex (gpt-6.1-sol) corrected the editor guide's monster screenshot alternative text and wrote its regression test.
- OpenAI Codex (gpt-6.1-terra) corrected the music timing prediction’s falsification procedure and wrote its regression test.
- OpenAI Codex (GPT-6) fixed the merge gate's per-game Level Map allowlist and wrote the regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed Little Shadows' jump diagnostic to draw the active disk's character blocks and wrote the regression test.
- OpenAI Codex (GPT-6) fixed narration pronunciation matching for THE CHEZ with a nonbreaking space and wrote the regression tests.
- OpenAI Codex (GPT-6) documented the graduation ceremony updates in the Pages release notes and wrote the regression test.
- OpenAI Codex (gpt-6.1-sol) preserved published DAST reports after failed refreshes and wrote the real-filesystem regression test.
- OpenAI Codex (gpt-6.2-astra) found the DAST lock acquisition and recovery races, fixed them, and wrote the concurrent CLI and index consistency tests.
- OpenAI Codex (gpt-6.2-astra) bounded the wait for a live DAST writer and strengthened the lock recovery and report consistency tests.
- OpenAI Codex (gpt-6.1-sol) serialized concurrent DAST report writers and wrote a regression test using overlapping real CLI processes.
- OpenAI Codex (gpt-6.1-sol) fixed DAST report ownership after refused renders and wrote real-filesystem regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed the memory audit's unmatched task filters and wrote regression tests.
- OpenAI Codex (gpt-6.1-terra) fixed file-link handling in the duplicate-palette audit and wrote its regression test.
- OpenAI Codex (gpt-6.2-astra) fixed a crash in the duplicate-palette audit when a game's disk/ contains a directory entry, and wrote the regression test.
- OpenAI Codex (gpt-6.1-sol) fixed case-insensitive DOS palette grouping and merging and wrote the regression tests.
- OpenAI Codex (gpt-6.1-terra) fixed and tested touch audit measurements for controls outside the viewport.
- OpenAI Codex (gpt-6.1-terra) fixed Pocket card display settings preservation across directory casing and wrote the regression test.
- OpenAI Codex (GPT-6) bounded the CYD replay's upcoming-event scans and wrote the regression test.
- OpenAI Codex (gpt-6.1-sol) fixed deferred game-box draws and viewer opens after shelf disposal and wrote the regression tests.
- OpenAI Codex (GPT-6.2 Astra) fixed the block capacity check for Pass the Pie’s sky variants and wrote the regression tests.
- OpenAI Codex (gpt-6.2-astra) corrected the game version for the thirteen-level edition of Pass the Pie and wrote its regression test.
- OpenAI Codex (GPT-6.2 Astra) corrected the engine release notes for oversized PS/1 voices and wrote the regression test.
- OpenAI Codex (GPT-6.2 Astra) corrected the DOS fidelity comparator's pixel scores, exact tick count, and handling of empty tick ranges and wrote regression tests.
- OpenAI Codex (GPT-6.1 Sol) fixed the music track picker’s touch targets and wrote the browser regression test.
- OpenAI Codex (GPT-6.1 Sol) corrected the next graduation message and its regression tests.
- OpenAI Codex (GPT-6.2 Astra) validated the memory audit’s cycle count and wrote regression tests.
- OpenAI Codex (GPT-6.2 Astra) fixed Pocket host-check repository discovery in checkout paths containing spaces and wrote the regression tests.
- OpenAI Codex (GPT-6.1 Sol) fixed package release retries and partial game-disk test coverage, and wrote the regression tests.
- OpenAI Codex (GPT-6.1 Sol) fixed the audio audit's input listener identity and wrote regression tests.
- OpenAI Codex (GPT-6.1 Sol) reproduced and fixed manual printing after closing build notes and wrote its browser regression test.
- OpenAI Codex (GPT-6.1 Sol) fixed screenshot shortcut focus and tested movement-key releases in Chromium.
- OpenAI Codex (GPT-6.1 Sol) corrected the house roof placement comment in The Mountain Moved Next Door and tested it against the roof tiles.
- OpenAI Codex (GPT-6) fixed and tested copy recognition for linked games, ZIP imports, desk disks, and DOS game folders. OpenAI Codex (GPT-6.2 Astra) found and fixed three follow-up issues with designer saves, catalog copy selection, and linked copies’ notes, and wrote their regression tests.
- OpenAI Codex (GPT-6.2 Astra) reproduced and fixed the DOS designer regressions in reading original disks and saving to existing game copies, and added regression tests.
- OpenAI Codex refreshed the slow-test list, corrected fast-test selection for games, and sped up test fixtures and the Pocket writer’s self-check.
- OpenAI Codex corrected and tested the editor’s shared-file counts in Replace and Delete confirmations.
- OpenAI Codex fixed and tested offline download cancellation, progress announcements, and walkthrough file handling and layout.
- OpenAI Codex fixed and tested screen reader announcements for demo recording, offline downloads, walkthrough files, and game versions.
- OpenAI Codex removed the unused inline image option for download cards and tested the build helper’s signature.
- OpenAI Codex corrected the downloadable web player’s canonical metadata and updated its regression test.
- OpenAI Codex fixed and tested the phone kit download builder’s required firmware inputs.
- OpenAI Codex fixed and tested parchment edge detection in the card text-fit check.
- OpenAI Codex fixed and tested the Starter question dialog’s count for an empty list and its scroll hint.
- OpenAI Codex fixed and tested demo availability retries and hidden-tab playback on the home showcase.
- OpenAI Codex corrected the Pocket exporter and its regression test for untimed menu-list pictures.
- OpenAI Codex strengthened the patching manual test for extension offsets and stock bytes.
- OpenAI Codex fixed and tested damage accounting in the Pass the Pie walkthrough check.
- OpenAI Codex fixed and tested the duplicate awning block and overwritten flower placement in Kit's Shop.
- OpenAI Codex (GPT-6.2 Astra) fixed and tested recovery when the same project is damaged more than once.
- OpenAI Codex fixed and tested the byte comparison used to clean up damaged project copies.
- OpenAI Codex fixed and tested keeping damaged project copies whose Recently deleted write fails.
- OpenAI Codex fixed and tested the CD library's Gameware and Shareware maker order.
- OpenAI Codex fixed and tested cancellation of the synthesized startup clunk for THE CHEZ.
- OpenAI Codex added and tested keyboard panning in the phone model viewer.
- OpenAI Codex fixed and tested retries for stalled archive file requests.
- OpenAI Codex fixed and tested project download preview preferences.
- OpenAI Codex fixed and tested editor autosave queuing on slow storage.
- OpenAI Codex reproduced and fixed port collisions in the editor browser test fixture.
- OpenAI Codex fixed and tested indexed inventory comparisons in the Pocket host replay check.
- OpenAI Codex added dialog audit coverage for the Sounds editor’s PC speaker option.
- OpenAI Codex fixed and tested tables following lists in printed instruction books.
- OpenAI Codex fixed and tested the read-only notice across Overview tabs.
- OpenAI Codex fixed and tested project identity storage and UTF-8 library titles for Pocket Player downloads.
- OpenAI Codex fixed and tested courier mail when storage is full.
- OpenAI Codex fixed and tested forced Stage Box rebuilds after an interrupted manifest write.
- OpenAI Codex fixed and tested checkpoint handling for editor notes.
- OpenAI Codex fixed checkpoint writes across tabs and tested concurrent stamps.
- OpenAI Codex fixed column headings on code sheets and tested their printed and interactive cards.
- OpenAI Codex fixed and tested the Pocket Player SD sender’s file order.
- OpenAI Codex fixed and tested incomplete model downloads and pinch zoom in the phone viewer.
- OpenAI Codex (GPT-6.1 Terra) corrected the 150 Blocks Starter's block limit wording.

- OpenAI Codex (GPT-6.1 Sol) adopted compact tiled signs in 150 Blocks, positioned the boards clear of the tower and doors, and updated the shared block count and its tests.
- OpenAI Codex (GPT-6.2 Astra) corrected Kit’s and the Starter helpers’ pronouns in player text and wrote the regression test.
- OpenAI Codex fixed and tested argument validation for the Ghost Jack snapshot command.
- OpenAI Codex removed a private research filename from the Programmer’s Guide and updated its public-copy test.
- OpenAI Codex added the level 3 locked-door ground jump to the Your First Game bot check.
- OpenAI Codex corrected the editor save indicator test for localized times.
- OpenAI Codex corrected the sound editor’s touch layout and wrote its regression tests.
- OpenAI Codex fixed and tested Undo after bulk removal of imported games. OpenAI Codex (gpt-6.1-sol) added indexed expiry, metadata-only shelf listings, direct record lookup and browser regression tests.
- OpenAI Codex wrote the walkthrough player close regression test.
- OpenAI Codex fixed and tested keyboard focus updates in home tile collections.
- OpenAI Codex corrected and tested the CP437 import path in the retro overview.
- OpenAI Codex fixed and tested the Meet the Monsters contact and damage check.
- OpenAI Codex corrected and tested the upper ford crossing count in the Mountain Next Door route guide.
- OpenAI Codex added and tested the route check for collecting the upper ford pie.
- OpenAI Codex fixed and tested laser text width measurements for unsupported characters.
- OpenAI Codex fixed and tested the touch target for Exact numbers in the monster path editor.
- OpenAI Codex fixed and tested the walkthrough bot’s recognition of repeating flight animations.
- OpenAI Codex corrected the contributor guide’s verification checklist and wrote its regression test.
- OpenAI Codex fixed and tested retries for recorded phone clips and silent handling of empty phone captions.
- OpenAI Codex updated the muted Library music test to check when the audio engine is requested.
- OpenAI Codex corrected the word-line match label in `npm run already` and tested it with overlapping search words.
- OpenAI Codex fixed and tested recorded bark retries, the outside dogs’ quiet period, and the timing of paired barks.
- OpenAI Codex updated the text screen pixel test for single-color palette changes.
- OpenAI Codex fixed the assembly camera’s tilt limit and tested keyboard and drag reversals.
- OpenAI Codex fixed the Dig It title demo checker and tested a recording cut at the first door.
- OpenAI Codex (gpt-6.2-astra) corrected the merge guard's handling of relative checkout paths, removed the checkout helper's unused notes directory check, and wrote the regression tests.
- OpenAI Codex fixed build folder handling and credential matching in the leak sweep and wrote their regression tests. OpenAI Codex (gpt-6.2-astra) fixed and tested rule validation and file scan error reporting.
- OpenAI Codex fixed and tested incomplete HTTP transfer detection in page-load performance traces.
- OpenAI Codex corrected the Starter opening's block timing comment and wrote its regression test.
- OpenAI Codex fixed local walkthrough URL construction and wrote its regression tests.
- OpenAI Codex fixed and tested color preservation in Pocket Player thumbnails.
- OpenAI Codex fixed and tested static page routing in the development server.
- OpenAI Codex fixed the Wired Room demo check and tested its rejection of an extra fall.
- OpenAI Codex fixed and tested the Cutscenes bot's timed-floor check.
- OpenAI Codex added the erosion speck check to the manger trinket regression test.
- OpenAI Codex corrected and tested the desk message for a missing project disk.
- OpenAI Codex wrote the regression test for sentence and splice timing on the recorded phone line.
- OpenAI Codex fixed and tested retries for Level Maps thumbnails and the viewer.
- OpenAI Codex fixed and tested navigation away from the home page while it loads.
- OpenAI Codex fixed and tested the silver key pickup and door payment checks in the Stronger Keys title demo.
- OpenAI Codex fixed the missing monsters in the Meet the Monsters map preview and tested its pixels against the DOS disk. Codex also fixed and tested unknown ID handling in the Starter map preview command.
- OpenAI Codex fixed and tested hosted ZIP lookups for files that share a DOS name.
- OpenAI Codex added regression tests for missing and malformed catalogs in the private disk isolation check.
- OpenAI Codex corrected Kit’s placement in the Three Tokens progress shot and wrote its pixel regression test.
- OpenAI Codex corrected the Countdown title demo timing check and wrote its regression test.
- OpenAI Codex fixed and tested transparent padding in the Colors That Work shape check.
- OpenAI Codex fixed and tested contrast sampling for the text-page ink advisory.
- OpenAI Codex wrote the scene Escape timing regression test.
- OpenAI Codex fixed and tested courier trip persistence and replay retention.
- OpenAI Codex fixed and tested desk audio warmup cleanup, round-trip report defaults, and unreadable ZIP reporting.
- OpenAI Codex fixed and tested the minimum scroll smoothing setting.
- OpenAI Codex corrected and tested the Starter group named in the Pick It Up title artwork comment.
- OpenAI Codex fixed and tested the performance budget verifier.
- OpenAI Codex fixed and tested Starter Grid validation.
- OpenAI Codex fixed and tested badge generation in checkout paths containing spaces.
- OpenAI Codex fixed and tested Starter card overflow detection.
- OpenAI Codex fixed, tested, and documented walkthrough screenshot sampling.
- OpenAI Codex clarified the Face Dial color test and fixed and tested fill clipping on code wheels.
- OpenAI Codex fixed and tested the link preview audit for builds with no preview pictures.
- OpenAI Codex fixed and tested land connectivity in wrapped overworlds.
- OpenAI Codex strengthened the DOS floppy export test for in-place changes to file bytes.
- OpenAI Codex fixed and tested file and header size validation in the historical player inventory.
- OpenAI Codex fixed and tested decoration spacing validation in the graduation hall builder.
- OpenAI Codex corrected and tested the public guide to handing off uncommitted edits.
- OpenAI Codex fixed and tested pitch handling in the pronunciation word report.
- OpenAI Codex fixed and tested the Hint Giant’s silence timeout.
- OpenAI Codex fixed and tested same-family track colors in the music editor.
- OpenAI Codex fixed and tested interrupted local backup restores.
- OpenAI Codex wrote the regression test for the Sandbox BBS menu and prompt colors.
- OpenAI Codex fixed and tested cleanup when the editor replaces a paused Undo notice.
- OpenAI Codex corrected the Noodle Observatory scene guide and tested its scene count and palette-specific invisible-wall check.
- OpenAI Codex fixed and tested Home and End on the active monster path tab.
- OpenAI Codex fixed and tested the home smoke check for sideways scrolling on phones.
- OpenAI Codex corrected and tested the camera command in the contributor instructions.
- OpenAI Codex corrected and tested the editor guide’s First steps checklist instructions.
- OpenAI Codex fixed and tested the import history reader for damaged entries.
- OpenAI Codex fixed and tested DOS hardware preference restoration.
- OpenAI Codex fixed and tested phrase matching and temporary image cleanup in the camera OCR command.
- OpenAI Codex fixed and tested checkpoint lookup when making an optimized copy.
- OpenAI Codex fixed and tested disk size formatting in the Maximus magazine listing.
- OpenAI Codex fixed and tested transaction handling for imported title repairs.
- OpenAI Codex fixed and tested decoding of the CP437 house glyph in DOS text files.
- OpenAI Codex fixed and tested the storm puddle colors in Rain on the Path.
- OpenAI Codex fixed and tested serial connection teardown and the log line limit in the Pi remote.
- OpenAI Codex fixed and tested trailing-byte reporting in the block editor.
- OpenAI Codex fixed and tested the cryptex head section in the assembly viewer.
- OpenAI Codex fixed and tested the native packaging commands’ message for games unavailable for download.
- OpenAI Codex fixed and tested the packaging of Pocket Player firmware notices. OpenAI Codex (GPT-6.2 Astra) traced the LittleFS revisions, added their notices, and tested the credits.
- OpenAI Codex fixed and tested reporting of read-only storage errors.
- OpenAI Codex fixed and tested reachability in generated castle keeps.
- OpenAI Codex fixed and tested exclusion of the Pocket Player installer and firmware from offline downloads.
- OpenAI Codex fixed and tested the flock visibility report.
- OpenAI Codex (GPT-6.2 Astra) fixed the bird count check in the Birds of a Feather title demo checker and wrote its regression test.
- OpenAI Codex wrote the regression test for the Settings menu’s backup button.
- OpenAI Codex corrected the Spend It coin exercise, checked the unpaid stall attempt in its demo, validated Starter shop prices, and added regression tests.
- OpenAI Codex fixed and tested plaque placement in the shared game builder.
- OpenAI Codex corrected the BBS patching guide and tested its menu example and the Programmer's Guide stock bytes.
- OpenAI Codex fixed and tested FLAGS PLAYED command validation.
- OpenAI Codex fixed and tested the Who Wins? lesson check for a star hitting the big one.
- OpenAI Codex fixed and tested replay error handling in the Who Do You Want to Be? title demo checker.
- OpenAI Codex fixed and tested update notifications in Settings and the update notice.
- OpenAI Codex corrected and tested the joystick help in Take the Wheel.
- OpenAI Codex fixed and tested tap zoom in the map editor.
- OpenAI Codex fixed and tested keyboard scrolling during editor history restoration.
- OpenAI Codex fixed and tested trinket loading on the box shelf.
- OpenAI Codex fixed and tested the PLAYGAME title color in the Technical Reference memory diagram.
- OpenAI Codex fixed and tested type-ahead on empty editor lists and keyboard entry into the Files drawer.
- OpenAI Codex fixed and tested Escape handling during the scene exit fade.
- OpenAI Codex corrected and tested the timeout for checking notices in exported downloads.
- OpenAI Codex fixed and tested offline postcard stamps and the DOS postcard title refresh.
- OpenAI Codex fixed and tested the Flicker and Flow animation placement and title demo checks.
- OpenAI Codex fixed and tested duplicate game import confirmation.
- OpenAI Codex fixed and tested archive part validation.
- OpenAI Codex fixed and tested the Level check for a game menu that still uses the default title.
- OpenAI Codex fixed and tested guest disk isolation and disposal.
- OpenAI Codex fixed and tested clipboard verification in the error-notice check.
- OpenAI Codex fixed and tested screen-settle timeouts in the headless desk driver.
- OpenAI Codex updated and tested the Home Keys guide to the optional three-coin ledge.
- OpenAI Codex fixed and tested carriage return handling in the agent usage CSV export.
- OpenAI Codex fixed and tested the Warning First bot’s warning picture checks.
- OpenAI Codex fixed and tested the black-light poster’s reduced-motion glance cue.
- OpenAI Codex fixed and tested resource name collisions in Pocket Player exports.
- OpenAI Codex corrected the Round and Round title layout and tested all four car silhouettes.
- OpenAI Codex fixed and tested same-day updates and Imported tab selection in the What’s new tour.
- OpenAI Codex fixed and tested inherited hero projectiles in Pocket Player exports.
- OpenAI Codex added the regression test for the keys in the Blaster walkthrough.
- OpenAI Codex corrected the VOC buffer allocation row in the Programmer’s Guide and wrote its regression test.
- OpenAI Codex fixed and tested level selector validation for the Thank-You Parade picture exporter.
- OpenAI Codex fixed and tested the quiet-period bird check in Seeds and Nests.
- OpenAI Codex fixed and tested return links between Starter scenes with intro cards.
- OpenAI Codex fixed and tested the Lightning verification tools.
- OpenAI Codex (GPT-6.2 Astra) added Lightning’s dark-interval check and its regression tests.
- OpenAI Codex fixed and tested figure numbering for reused drawings in the Technical Reference booklet.
- OpenAI Codex fixed and tested BIOS board code validation.
- OpenAI Codex fixed and tested serial setup confirmation for the Pocket Player.
- OpenAI Codex fixed and tested the graduation walkthrough’s countdown gate check.
- OpenAI Codex tested the order and timing of Lucky Cat’s countdown bells.
- OpenAI Codex fixed manual loading and tested retrying a missing Starter lesson.
- OpenAI Codex corrected and tested the release guide’s instructions for retaining site deployments.
- OpenAI Codex fixed and tested silence timing in the DOSBox WAV analyzer.
- OpenAI Codex fixed and tested the filtered dialog audit summary.
- OpenAI Codex fixed and tested the sample table row headers in the Owner’s Guide.
- OpenAI Codex fixed and tested the Wayback save queue and lookup error reporting.
- OpenAI Codex corrected the Privacy page’s backup instructions and tested the clearing guidance.
- OpenAI Codex fixed and tested Starter lead appearances on the Cast page.
- OpenAI Codex tested event registration and removal for editor undo shortcuts.
- OpenAI Codex fixed and tested conflicting Pocket card command-line options.
- OpenAI Codex fixed and tested browser context cleanup in the dialog measurement tests.
- OpenAI Codex fixed and tested the editor’s file count accessibility and shareware notice layout on phones.
- OpenAI Codex fixed and tested monster counts in the map generator preview.
- OpenAI Codex fixed and tested walkthrough segment selection in the Pocket host checker.
- OpenAI Codex fixed and tested the Switches title demo checker.
- OpenAI Codex fixed and tested how the SDK README examples run from standard input.
- OpenAI Codex fixed and tested Markdown table separator handling in printable instruction books.
- OpenAI Codex fixed and tested Guide navigation while a level is opening.
- OpenAI Codex fixed and tested playback cleanup in the paper die fold viewer.
- OpenAI Codex fixed and tested filename allocation for animation clips.
- OpenAI Codex fixed and tested black-light image cleanup when a game box is released.
- OpenAI Codex fixed and tested drop cancellation in walkthrough recordings.
- OpenAI Codex bounded nightly failure log excerpts and tested truncation.
- OpenAI Codex fixed and tested the More menu’s accessible name.
- OpenAI Codex fixed and tested toolkit palette lighting for Node.js buffers and text rendering for large numbers of empty lines.
- OpenAI Codex fixed and tested touch selection for adjacent map exits.
- OpenAI Codex aligned the four stars on the Ride Along title screen and tested their rendered positions.
- OpenAI Codex updated and tested the Room to Room victory caption.
- OpenAI Codex isolated the felt egg fixture for desk screenshots and tested screenshot profile setup.
- OpenAI Codex fixed and tested inventory picker input in the Pocket Player host replay check.
- OpenAI Codex fixed and tested frame selection for editor screenshots.
- OpenAI Codex (GPT-6.2 Astra) fixed editor screenshot readiness and wrote the missing-map regression test.
- OpenAI Codex fixed and tested the full-cycle check in the Roll the Dice walkthrough bot.
- OpenAI Codex fixed and tested the disk box divider controls during search.
- OpenAI Codex corrected the Junior Lab phone dial simulation report and tested the dial and case floor geometry.
- OpenAI Codex fixed and tested fallback folder names on the Sample CD.
- OpenAI Codex corrected the Course 1 figure output path in the script guide and wrote its regression test.
- OpenAI Codex (gpt-6.2-astra) clarified the script guide's path conventions and extended the regression test.
- OpenAI Codex (gpt-6.1-sol) fixed and tested the script guide checks for LF and CRLF checkouts.
- OpenAI Codex fixed and tested circular slide list handling in Pocket Player exports.
- OpenAI Codex fixed and tested Color help subscription cleanup and course poster PNG encoding.
- OpenAI Codex fixed and tested viewport clipping for desk screenshots.
- OpenAI Codex fixed and tested saved map view geometry validation and cleanup when switching maps.
- OpenAI Codex fixed and tested section-link validation, metadata parsing and JSON-LD address checks in the built-site SEO audit. The audit uses parse5 by Ivan Nikulin and contributors (MIT) and its character reference decoder, entities by Felix Böhm (BSD-2-Clause).
- OpenAI Codex fixed and tested game lookup for the DOS transferred-game player.
- OpenAI Codex fixed and tested the Under the Surface title-demo check.
- OpenAI Codex fixed and tested the simulator’s handling of missing character files.
- OpenAI Codex fixed and tested demo inspection retries on the home showcase.
- OpenAI Codex fixed and tested the shore Starter’s demo replay verdict and timed-block preview.
- OpenAI Codex corrected and tested the Maps Within Maps title demo check.
- OpenAI Codex corrected and tested the south gate editing exercise in the Maps Within Maps manual.
- OpenAI Codex fixed and tested how Scoot displays game titles and refreshes the open card.
- OpenAI Codex fixed and tested pair selection in the color cues audit.
- OpenAI Codex fixed and tested the offline check for recorded phone and tour playback.
- OpenAI Codex corrected the Keys and Doors lessons on key costs and tested both text pages.
- OpenAI Codex fixed and tested pinch zoom in the phone viewer.
- OpenAI Codex fixed and tested missing-page diagnostics in the Pocket Player card host check.
- OpenAI Codex fixed and tested conflicting Pocket Player card export options.
- OpenAI Codex fixed and tested phone board fabrication exports and download validation.
- OpenAI Codex corrected and tested the multi-page talk question in Say Something.
- OpenAI Codex added the browser test for code sheet keyboard selection and puzzle answers.
- OpenAI Codex corrected and tested the Stick Man Stars joystick jump, star counter description, and demo recording instructions.
- OpenAI Codex corrected and tested the starting jump count in Boots and Jet Pack.
- OpenAI Codex fixed and tested candidate reporting in walkthrough key searches.
- OpenAI Codex added the row-dithering regression check for gradient shading.
- OpenAI Codex repaired and tested the hat-tip animation in Final Curtain.
- OpenAI Codex fixed and tested Windows paths in release size checks.
- OpenAI Codex fixed and tested partial Stage Box output recovery.
- OpenAI Codex corrected and tested the one-disk installer wording in the guide.
- OpenAI Codex (gpt-6.2-astra) fixed and tested the guide installer’s handling of a caller’s existing GMIDIR variable.
- OpenAI Codex (gpt-6.2-astra) found and fixed the Guide installer’s argument checks and added tests for destination selection, file preservation and environment cleanup on MS-DOS 3.30.
- OpenAI Codex fixed and tested the left hedge and title demo checks in Scroll or Stay.
- OpenAI Codex fixed and tested waterfall screenshot selection in the developer tools.
- OpenAI Codex fixed and tested temporary file cleanup in the Pocket Player controls check.
- OpenAI Codex corrected and tested the comparison cards in Colors That Work.
- OpenAI Codex fixed navigation focus and tested delayed rendering and Back in Chromium.
- OpenAI Codex fixed and tested the code wheel fallback for empty vector faces.
- OpenAI Codex fixed and tested DOS and web recording in the fidelity scripts.
- OpenAI Codex fixed and tested the phone board export checks.
- OpenAI Codex fixed and tested saved task retention and Unicode title matching in the assistant’s to-do list.
- OpenAI Codex corrected the Kit's Shop win caption and tested its title demo.
- OpenAI Codex fixed and tested missing capture reporting in the light-shot tool.
- OpenAI Codex corrected the speed setting name in the Slow Computers manual and tested the five affected pages.
- OpenAI Codex fixed and tested screen navigation and case selection in the theme recheck.
- OpenAI Codex fixed silent syllables and tested linear syllable lookup in the mumble synthesizer.
- OpenAI Codex fixed and tested worker startup and empty runs in the malformed-file checks.
- OpenAI Codex fixed and tested slow-PC music timing after system-exclusive records.
- OpenAI Codex fixed and tested reset cancellation when leaving the desk.
- OpenAI Codex fixed and tested anchor scoring and frame validation in the fidelity scripts.
- OpenAI Codex fixed and tested the tin heart status in short Saves & scores windows.
- OpenAI Codex fixed and tested QR keep-out sizing for the standard phone board.
- OpenAI Codex added the Rain on the Path route check for splash pictures and its regression test.
- OpenAI Codex updated and tested the magazine illustration description for THE CHEZ.
- OpenAI Codex corrected and tested the wind-column instructions in the Slippery and Bouncy manual.
- OpenAI Codex fixed and tested the desk CD-ROM spin-up and floppy insert duration.
- OpenAI Codex fixed and tested the saved filename shown after a file picker import.
- OpenAI Codex corrected and tested the reproduction commands in the file fuzzing case study.
- OpenAI Codex fixed and tested triangle-to-body clearance measurements for the phone kit.
- OpenAI Codex added required metadata checks for every Starter in the hero deal.
- OpenAI Codex fixed booklet diagram placement after lists and tested the Technical Reference diagrams.
- OpenAI Codex fixed and tested retrying the Starter question index on Home.
- OpenAI Codex implemented and tested indexed crash recovery for the private intake ledger.
- OpenAI Codex fixed the Day and Night palette checker and wrote its dusk regression tests.
- OpenAI Codex fixed and tested Pi sound recovery after a failed game file read and music startup while browser audio resumes.
- OpenAI Codex fixed the collision probe’s life counter and tested both monster collisions.
- OpenAI Codex fixed and tested the Disk labels layout audit’s fixture and selection checks.
- OpenAI Codex fixed and tested route validation in the Color Doors viewport checker.
- OpenAI Codex fixed and tested threshold validation in the seam scanner for The Mountain Moved Next Door.
- OpenAI Codex fixed and tested the quiet interval before drawing box thumbnails and the check for a completed box close.
- OpenAI Codex fixed and tested retail manual buttons on editor home game tiles.
- OpenAI Codex fixed and tested cancellation of concurrent hosted game archive reads.
- OpenAI Codex corrected the Try Again lesson coordinates and tested their map targets.
- OpenAI Codex fixed and tested the heavy-job scheduler.
- OpenAI Codex updated and tested the art course links used for sharing.
- OpenAI Codex fixed and tested how the error notice handles canceled operations.
- OpenAI Codex corrected and tested the Programmer’s Guide explanation of one-block plank landings.
- OpenAI Codex fixed and tested validation before writing Level Maps metadata.
- OpenAI Codex (GPT-6.2 Astra) added the filename length check and boundary tests for Level Maps metadata.
- Claude Opus 5.5 independently found the game sync check's unsafe regeneration advice for partial builds and reproduced the loss of saved metadata files. OpenAI Codex (GPT-6.2 Astra) fixed the advice for missing disks and wrote its regression tests.
- OpenAI Codex fixed and tested the Sound Board walkthrough’s sound-cutoff check.
- OpenAI Codex corrected and tested the game version and Frost Lot crossing deadline for the fifteen-level edition of The Thank-You Parade.
- OpenAI Codex corrected and tested the Science Fair recovery check’s description.
- OpenAI Codex fixed and tested the Score Popups final coin and demo payout checks.
- OpenAI Codex fixed and tested recovery of missing Year 2000 cryptex kit files.
- OpenAI Codex fixed and tested the timing of short pull-away sounds for THE CHEZ.
- OpenAI Codex tested the published ZIP links in development and production builds.
- OpenAI Codex fixed and tested the Score Popups frame capture tool.
- OpenAI Codex fixed and tested shelf updates in the Library TV.
- OpenAI Codex fixed and tested the development web player page metadata.
- OpenAI Codex corrected the game pack file order documentation and wrote its regression test.
- OpenAI Codex fixed and tested lock-number suggestions in the block editor.
- OpenAI Codex fixed and tested merge gate conflict marker detection in the maintained source README.
- OpenAI Codex wrote the regression test for manual screenshot requests.
- OpenAI Codex fixed and tested cleanup after editor tour screenshot encoding fails.
- OpenAI Codex fixed and tested the player speed menu’s initial selection.
- OpenAI Codex fixed and tested the Near and Far title demo checker’s replay timing.
- OpenAI Codex fixed and tested the Smash It title demo’s stuck coin check.
- OpenAI Codex fixed and tested the Tune-Up papercraft rebuild and parts list.
- OpenAI Codex fixed and tested the desk Machine settings preload and the Courier host test launcher.
- OpenAI Codex fixed and tested Level check warnings for repeating score penalty sounds and healing sound priority.
- OpenAI Codex fixed and tested retries in the example game senders and corrected the embedding and hosting guides.
- OpenAI Codex corrected the Starter level progress messages and tested both Show filters.
- OpenAI Codex fixed and tested declaration preflight rebuild failures.
- OpenAI Codex removed and tested a duplicate Starter check in the Sofa file library.
- OpenAI Codex fixed and tested reply deadlines in the Pocket Player SD card writer.
- OpenAI Codex corrected the Home Keys demo check and recorder instructions and added regression tests.
- OpenAI Codex fixed and tested the walkthrough view checker’s starting coordinates for moving monsters.
- OpenAI Codex fixed and tested level range validation in the Pass the Pie partial-run tool.
- OpenAI Codex wrote the headless audit for built title demos and saved walkthroughs.
- OpenAI Codex fixed and tested the Snow Trails route checks for drift growth and footprint persistence.
- OpenAI Codex fixed and tested rocket detection in the Fireworks title demo checker.
- OpenAI Codex fixed and tested the final dash crossing in the Kit’s Moves title demo.
- OpenAI Codex wrote the headless audit for built title demos and saved walkthroughs and tested its handling of missing required title recordings.
- OpenAI Codex (GPT-6.2 Astra) identified the stationary Fireworks demo failure, shared the rocket checks between the two replay tools, and wrote the regression tests.
- OpenAI Codex fixed and tested the Around the Room title demo checker.
- OpenAI Codex fixed and tested the Say Something title demo checker.
- OpenAI Codex fixed and tested replay error handling in the Health and Hearts title demo checker.
- OpenAI Codex fixed and tested the Teach, Test, Twist title demo checker.
- OpenAI Codex fixed and tested the Walking Very Far title demo checker.
- OpenAI Codex updated the Block Brains title demo and tested its gate and playback checks.
- OpenAI Codex fixed and tested the Slippery and Bouncy title demo checker.
- OpenAI Codex fixed and tested the Heat Waves evening hill check.
- OpenAI Codex fixed and tested the Big Bug title demo checker.
- OpenAI Codex fixed and tested replay validation for the Looks Like a Wall title demo.
- OpenAI Codex fixed and tested the Diagonal Wrap title demo checker.
- OpenAI Codex fixed and tested the Lights Out title demo checker.
- OpenAI Codex fixed and tested the throw count in The Giant’s title demo checker.
- OpenAI Codex fixed the Gusts title demo check and tested its damage and landing conditions.
- OpenAI Codex fixed and tested the Power Up title demo checker and corrected the canyon jump instructions.
- OpenAI Codex updated the Dig It walkthrough to demonstrate the shovel and tested its recorded controls. OpenAI Codex (GPT-6.2 Astra) added the saved-scene replay test for the scoop above the shaft.
- OpenAI Codex added the browser regression test for focus in the DOS page menu.
- OpenAI Codex fixed and tested keyboard navigation in the magazine Print menu.
- OpenAI Codex sped up the block editor history, phone recording, and phone Files button regression tests.
- OpenAI Codex implemented and tested background catalog preparation and cancellation for the development server.
- OpenAI Codex implemented and tested background catalog preparation for the development server.
- OpenAI Codex fixed generated dungeon map filenames and tested DOS filename collisions.
- OpenAI Codex updated the platform bot regression to require generation for its three named seeds.
- OpenAI Codex fixed and tested thumbnail scheduling for paper feelies in the desk.
- OpenAI Codex fixed and tested stderr routing for background game refreshes.
- OpenAI Codex fixed and tested platform layout verification in the map editor.
- OpenAI Codex revised and tested the home tour cue for the Games link and Game-Maker logo.
- OpenAI Codex added the regression test for stale tour narration.
- OpenAI Codex re-ran the tour's narration script for lines whose captions changed (four clips on November 24, 2026, and the editor's group headings on November 26, 2026), in the same local voices credited below.
- OpenAI Codex fixed and tested tour narration when a BBS prompt fails to appear.
- OpenAI Codex fixed and tested backward navigation in the guided tour.
- OpenAI Codex (GPT-6.2 Astra) audited the guided tours and corrected the controls they demonstrate on the game list and in the editor.
- OpenAI Codex fixed and tested the magazine toolbar layout on phones.
- OpenAI Codex fixed and tested keyboard save retries after project snapshot failures.
- OpenAI Codex fixed the hosted player’s save export status and added browser regression tests.
- OpenAI Codex corrected the WebKit appearance of the player setup dropdowns.
- OpenAI Codex fixed and tested collection size totals in the import chooser.
- OpenAI Codex fixed and tested large loose-file imports and the editor’s guidance for DOS name collisions.
- OpenAI Codex added and tested the editor confirmation for imports over unsaved edits.
- OpenAI Codex fixed and tested damaged-copy recovery after repeated Keep clicks.
- OpenAI Codex fixed and tested batch imports of ZIP files with the same filename.
- OpenAI Codex fixed trinket build cleanup, cache returns, and worker shutdown and added regression tests.
- OpenAI Codex fixed DOS achievement notice placement on short touchscreens and added its browser regression test.
- OpenAI Codex fixed keyboard focus and toolbar navigation in the player and added the Chromium regression test.
- OpenAI Codex fixed and tested the focused filename in the phone editor after a guided tour. OpenAI Codex (GPT-6.1 Terra) added the phone-width regression tests for focus visibility and restoration when the tour closes.
- OpenAI Codex corrected reduced-motion and sound controls for the tour and added regression tests.
- OpenAI Codex corrected and tested the Programmer’s Guide explanation of Escape during the exit fade.
- OpenAI Codex checked internal publication references, updated the Programmer’s Guide chapter map and tour documentation, and extended the book-link tests.
- OpenAI Codex corrected the DOS selection letters in the Programmer’s Guide and Technical Reference booklet and wrote the regression test.
- OpenAI Codex sped up Scene Maker source lookups and added regression tests.
- OpenAI Codex fixed and tested hostname wrapping in the download consent dialog.
- OpenAI Codex capped animation source links in the editor header and tested keyboard expansion.
- OpenAI Codex fixed and tested the phone editor’s reference counts after Scene Maker saves.
- OpenAI Codex fixed and tested filename truncation in the phone editor’s Files button. OpenAI Codex (GPT-6.2 Astra) added right-to-left filename support and tested selection through the file picker.
- OpenAI Codex adjusted the phone editor’s Files label and the desk keyboard’s printed function-key labels.
- OpenAI Codex enlarged and checked touch targets in the DOS player and Files panels.
- OpenAI Codex fixed and tested scrolling the focused achievement tab into view during keyboard navigation and record refreshes.
- **Import panel dismissal (November 22, 2026)**: OpenAI Codex updated the import panel, cancellation messages, and regression tests.
- OpenAI Codex fixed and tested DOS filename collisions and duplicate metadata handling during ZIP import.
- OpenAI Codex (GPT-6.1 Terra) verified mixed ZIP and loose-file collision reporting and extended its regression test.
- OpenAI Codex fixed and tested loose-file import cancellation, library refresh after saving, and duplicate counts in batch import summaries.
- OpenAI Codex fixed and tested save failure reporting for batch imports and loose game files.
- OpenAI Codex fixed and tested Level check routing through unused DOS contacts and one-way findings at map edges.
- OpenAI Codex fixed and tested cancellation of single-game ZIP and HTML imports.
- OpenAI Codex fixed and tested ZIP import reporting for unsupported compression and duplicate member paths.
- OpenAI Codex fixed and tested the import dialog after a save fails without an error message.
- OpenAI Codex extended the repository’s dead-code audit and reviewed unused type exports and Library styles.
- OpenAI Codex revised the recovery instructions in Quicksand and Lightning.
- OpenAI Codex corrected the Wired Room level 2 tour and tested its landmark order.
- OpenAI Codex corrected the Participation trophy badge description.
- OpenAI Codex tested focus restoration in the four game link dialogs and fixed Escape reaching the screen underneath.
- OpenAI Codex documented the tools package’s level grid and synthesized speech helpers, build cache inputs, and contributor troubleshooting for Node memory and Git worktree permissions.
- OpenAI Codex reviewed wrapping map views and corrected keyboard movement of link markers and Level check seam and link findings with regression tests.
- OpenAI Codex preserved emphasized instructions in the phone kit booklet filter and added its regression test.
- OpenAI Codex revised the phone booklet’s firmware simulation summary and added its regression test.
- OpenAI Codex fixed and tested upper-page program loading in both phone firmware simulators.
- OpenAI Codex fixed phone booklet filtering and Markdown table boundaries and added regression tests.
- OpenAI Codex generated and tested the static Art courses and Programmer’s Guide pages.
- OpenAI Codex revised Starter page labels, game preview descriptions, offline instructions and page links during the November 22, 2026 SEO review.
- OpenAI Codex corrected the TURBO BUTTON structured data and tested its URLs against the generated magazine page.
- OpenAI Codex fixed and tested offline home navigation from nested pages.
- OpenAI Codex corrected the mobile editor's asset reference count.
- OpenAI Codex fixed and tested scene usage counts and file references for projects containing multiple games.
- OpenAI Codex indexed scene references for the editor Overview and tested slot reads across categories.
- OpenAI Codex enlarged and tested touch targets for modal controls and achievement notice dismissal.
- OpenAI Codex adjusted touch target sizes on the Achievements page (November 22, 2026).
- OpenAI Codex clarified the contributor instructions for pre-merge checks and walkthrough timing.
- OpenAI Codex tested malformed game files and added WAV chunk, split-ZIP and walkthrough key bounds checks, minimized fixtures and regression tests (November 22, 2026).
- OpenAI Codex fixed map zoom at large wheel deltas and added its regression test.
- OpenAI Codex clarified the origins of the desk manuals in the web Guide and updated the contributor instructions for release notes.
- OpenAI Codex clarified the pin and tickle controls in the game help and TURBO BUTTON.
- OpenAI Codex fixed project backup file-name preservation and added a round-trip test (November 22, 2026).
- OpenAI Codex updated the SDK consumer verifier and its regression tests (November 22, 2026).
- OpenAI Codex scoped the site and exported game worker caches and migrated unchanged browsing entries from the shared cache, including offline shell reuse and recovery after an intermediate upgrade or a single quota failure, with lifecycle tests.
- OpenAI Codex (GPT-6) fixed retries after interrupted browsing cache migrations and wrote the lifecycle regression tests.
- OpenAI Codex (GPT-6) fixed offline updates after visits with a query string and tested shell reuse from both browsing caches.
- OpenAI Codex fixed Reload after another tab activates an update and tested both click orderings.
- OpenAI Codex fixed ZIP end-record validation and added regression tests for archive comments and empty ZIP prefixes (November 22, 2026).
- OpenAI Codex added ZIP entry CRC-32 validation and regression tests (November 22, 2026).
- OpenAI Codex fixed empty ZIP recognition and the editor import message and added regression tests (November 22, 2026).
- OpenAI Codex fixed the pause after the first manual in the Library tour on narrow screens (November 21, 2026).
- OpenAI Codex corrected references in the phone kit booklet and contributor documentation and extended the book link tests (November 21, 2026).
- OpenAI Codex improved screen reader and keyboard access to red-film hints, wrote spoken routes for the hint drawings, and added regression tests (November 22, 2026).
- OpenAI Codex fixed the repeated red film caption for screen readers and added a regression test (November 21, 2026).
- OpenAI Codex improved contrast for the draggable red film label (November 21, 2026).
- OpenAI Codex fixed the landscape touch player start poster and added phone layout regression coverage (November 21, 2026).
- OpenAI Codex fixed offline transfer size reporting and added release budget regression tests (November 21, 2026).
- OpenAI Codex fixed interrupted archive retries and wall poster reinsertion and added regression tests (November 21, 2026).
- OpenAI Codex fixed Pi remote sound log filtering and game status and added regression coverage (November 21, 2026).
- OpenAI Codex fixed ground run-up checks at ladder entrances and added a regression test (November 21, 2026).
- OpenAI Codex fixed ladder-top lock checks and tested the First Steps title demo assignment (November 21, 2026).
- OpenAI Codex fixed camera framing for progress shots on packed level maps and added a regression test (November 21, 2026).
- OpenAI Codex updated DOSBox rebuild staging, backup handling, and regression tests (November 21, 2026).
- OpenAI Codex fixed Level check reason editing and storage and added regression tests (November 21, 2026).
- OpenAI Codex fixed Credits navigation, map panel scrolling, map preview selection, and scene arrival checks and added regression tests (November 21, 2026).
- OpenAI Codex updated scene exit counts, shared arrival checks, card footer layout, and regression tests (November 21, 2026).
- OpenAI Codex fixed the mixed-entrance Level check, private address sweep and release SBOM target selection, and updated their tests and documentation (November 20, 2026).
- OpenAI Codex updated save import and delete error handling, safety backup retries, regression tests, and the saves guide (November 20, 2026).
- OpenAI Codex fixed release checks and community URL validation, added regression tests and clarified the package release guide (November 20, 2026).
- OpenAI Codex updated the pre-merge release fragment check, its tests and its documentation (November 19, 2026).
- OpenAI Codex (GPT-6.1 Terra) found that a bare carriage return could split a release fragment bullet. OpenAI Codex (gpt-6.2-astra) fixed bare carriage return handling in release fragments and wrote the regression tests (Q715).
- OpenAI Codex (GPT-6.2 Astra) fixed validation of CR-only release fragments and tested extra bullets and categories across all three line endings (Q717).
- OpenAI Codex (GPT-6.2 Astra) fixed release cuts that lost pending notes from CRLF changelogs and tested cuts with CRLF and bare CR line endings (Q716).
- Anthropic Claude Opus 5.5 and Claude Fable 5.2 independently found that mixed line endings could hide a second release fragment category. Claude Opus 5.5 fixed the parser and added the regression test (Q718).
- OpenAI Codex updated the tour checker and repaired tour targets on the cast page, in the Library and in the editor (November 19, 2026).
- OpenAI Codex updated the DOS player headings, wall clock label, and modem speed landmark (November 19, 2026).
- OpenAI Codex updated the library tile tooltips and wrote the library width sweep (November 19, 2026).
- OpenAI Codex updated the editor tour to show the Assistant on phones (November 19, 2026).
- OpenAI Codex updated the Achievements tour to show each category and the reset control (November 19, 2026).

- **Printables pagination (November 2026)**: OpenAI Codex, directed by Lewis Moten, adapted the Maximus manual headings and Pass the Pie map layout and their regression tests.

- **Tour selector source coverage (November 19, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, updated the tour data test to scan nested page modules after controls are split into smaller files. No tour content or third-party material was added.

- **Shared block timer finalization (November 18, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, extracted the shared timer helper and added regression tests. Existing game art and content credits remain; no third-party material was added.

- **Shared DOS tick timing (November 18, 2026)** (`web/packages/tools/src/kit/ticks.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, extracted one DOS block-clock conversion and segmented countdown helper used by ten games, with every game disk unchanged. No third-party material was added.

- **DAST picture helpers (November 2026)** (`web/packages/tools/src/kit/dastImage.ts`, `kit/dastSymmetry.ts`): Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten, wrote the DAST art check, its silhouettes and turns, and its search for swastika-like shapes (November 4), and the per-game contact sheet (November 14); the move into the tools package (November 18) is credited under Picture review helper packaging; Hermes Agent running OpenAI Codex (GPT-6.2 Astra), with Claude Opus 5.5 as lead, made the symmetry debug output safe in browser bundles (November 20). No third-party code is included.

- **Event log for bot runs (November 14, 2026)** (`web/packages/tools/src/kit/eventLog.ts`): Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten, wrote the log of key edges, score changes, scene changes and deaths over the headless simulation, and the intent check that reads it.

- **Achievement descriptions (November 22, 2026):** OpenAI Codex clarified which games count toward the Sandbox badges and game-count milestones. OpenAI Codex (GPT-6) corrected and tested the finish milestone descriptions, wrote the release note, and tested milestone reachability against the catalog.

- **Achievement catalog organization (November 18, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing achievement catalog into typed modules by group. No new third-party code or assets were added.

- **Sample CD build organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing catalog build script into modules by responsibility. No new third-party code or assets were added.
- **SEO build organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing crawlable-page generator into modules by responsibility. No new third-party code or assets were added.
- **Project files organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing catalog loading and hosted-file transport into modules. No new third-party code or assets were added.
- **Tour engine organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing guided-tour player into modules by responsibility. No new third-party code or assets were added.

- **Home shell organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing home game models, adapters, filters and address helpers into modules. No new third-party code or assets were added.

- **Integrator organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing integrator editor's song playback, panel resizing and selected-scene form into local modules. No new third-party code or assets were added.

- **Workspace shell organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing editor workspace sidebar and play-session ownership into modules. No new third-party code or assets were added.

- **Map editor organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing map editor into modules by responsibility. No new third-party code or assets were added.

- **OpenAI Codex** helped audit imported archive walkthroughs and wrote the walkthrough
  bot's missing background lookups, sustained flight steering, complete-recording
  verification, and regression tests,
  directed by Lewis Moten.

- **Shakespeare in Sweatpants sound cutoffs (November 16, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, made monster-kill and hop sounds play as PC-speaker effects in scenes where a song clip or voice is playing, so the clip is no longer cut off. No new third-party material was added.
- **Starter screen backgrounds and sharing (November 15–16, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, redrew common screen ground as horizontal grass and dirt bands and adapted ordinary Starter menus, level and ending cards, text-page palettes, and Kit’s intro for byte-identical sharing. Existing title, lesson, hero, music and engine credits remain; no third-party material was added.
- **Starter held-rise jumps (November 24, 2026)**: OpenAI Codex adapted the default jump and bot timing for Near and Far, Walking Very Far, Ride Along, and Take the Wheel, and refreshed the Take the Wheel walkthrough.

- **Starter held-rise jumps, throwing heroes (November 29, 2026)**: Claude Opus 5.5 (Anthropic), directed by Lewis Moten, adapted the approved First Steps jump and bot timing for Drop Down, Fireworks Night, The Giant, Throw It, and Who Wins?, and refreshed four games' walkthroughs and the five games' level metadata. No new third-party material was added.
- **Starter held-rise jumps, batch H (November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, adapted the approved First Steps jump and bot timing for Slow Computers, Sound Board, Sounds and Music, Not That Key, Spend It, Switches, Seeds and Nests, and Three Tokens, and refreshed their walkthroughs and level metadata. No new third-party material was added.
- **Starter held-rise jumps, batch F (November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, adapted the approved First Steps jump and bot timing for Score Popups, Stronger Keys, Wired Room, Quicksand, Rain on the Path, Room to Room, The Same House, Say Something, and refreshed their walkthroughs and level metadata. No new third-party material was added.
- **Starter scroll framing, batch A (November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added raised entrances and fixed vertical views to Beams and Fog, Beat the Clock, Block Brains, 150 Blocks, and Big Bug, and reviewed the camera constraints in First Steps, Both Together, and Round and Round. No new third-party material was added.
- **Starter raised-start scroll design, batch B (November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added raised entrances and steady vertical views to the flat rooms in Three Phases, Smash It, Coins and Score, Color Doors, Countdown, Cutscenes, Day and Night, and Everybody Talks, preserving scrolling in the drop stages and refreshing walkthroughs and level-view metadata. No new third-party material was added.

- **Starter held-rise jumps, batch D (November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, adapted the approved First Steps jump and bot timing for _Graduation: Story and Finish_, _Graduation: Wiring and Worlds_, _Gravity On, Gravity Off_, _Gusts_, _Health and Hearts_, _Heat Waves_, _To the Horizon_, and _Keys and Doors_.
- **Starter held-rise rollout (batch E, November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, applied the approved First Steps jump and bot timing to Kit's Shop, Leaves in the Wind, Lightning, Lightning Bugs, Lights Out, Rooms on One Map, Parallax, and Pictures and Cartoons, and refreshed their walkthroughs and level metadata. No new third-party material was added.
- **Source documentation review (part 17, recovery)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, recovered the earlier documentation corrections and checked the same retail-box, painted-cover, desk-PC and room-prop READMEs against the current source. The painted-cover README still needed no correction. No implementation or third-party material changed.

- **Source documentation review (part 17)**: **Hermes Agent running Claude Opus 5.5** (Anthropic), directed by Lewis Moten, checked the retail-box, painted-cover, desk-PC and room-prop READMEs against the source and corrected their import boundaries, kit-tile and kit-camera descriptions and test lists, and added the two props `index.ts` installs that the props list left out. The painted-cover README needed no correction. No implementation or third-party material changed.

- **Starter held-rise rollout (batch B, November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, applied the approved First Steps jump and bot timing to Smash It, Coins and Score, Color Doors, Countdown, Cutscenes, Day and Night, and Everybody Talks, and refreshed their walkthroughs and level-view metadata. No new third-party material was added.
- **Offline download tiers (November 15, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, wrote the per-file manifest, resumable verified downloads, tier selection (including separate Starters, Sandbox, Specials, Bizarre and CD groups, saved-selection migration and a compact landscape picker), offline availability messages, tests and documentation. No new third-party code or assets were added.
- **Starter lesson intent declarations**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, added advisory lesson declarations for First Steps, Boots and Jet Pack, Stronger Keys, Under the Surface, Throw It, Pick It Up, Drop Down, and Coins and Score. No levels, routes, walkthroughs, or game content changed.
- **Starter lesson intent declarations (December 6, 2026)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, declared and checked key and move lessons for Big Bug, Gravity On Gravity Off, Home Keys, Many Weapons, Slide and Drift, Ride Along, Take the Wheel, Dig It, Quicksand, and The Giant. These declarations describe existing bot routes and leave game content unchanged.
- **Starter lesson intent declarations (December 6, 2026, second batch)**: **OpenAI Codex (GPT-6.2 Astra)**, directed by Lewis Moten, declared and checked movement lessons for Both Together, Meet the Monsters, Try Again, Power Up, Don't Get Seen, Looks Like a Wall, Slippery and Bouncy, Teach, Test, Twist, Watch Your Step, and Your First Game.
- **Starter lesson intent declarations (December 6, 2026, third batch)**: **OpenAI Codex (GPT-6.2 Astra)**, directed by Lewis Moten, declared and checked key and move lessons for Around the Room, Three Phases, Corner View, Diagonal Wrap, Fireworks Night, Follow Me, Gusts, Overhead, Warning First, and Who Wins?
- **Starter lesson intent declarations (December 6, 2026, fourth batch)**: **OpenAI Codex (GPT-6.2 Astra)**, directed by Lewis Moten, declared and checked key and move lessons for Beat the Clock, Block Brains, 150 Blocks, Smash It, Who Do You Want to Be?, Lightning, Lights Out, Road Tiles, Snow Trails, and Out Loud.
- **Starter lesson intent declarations (December 6, 2026, fifth batch)**: **OpenAI Codex (GPT-6.2 Astra)**, directed by Lewis Moten, declared and checked move lessons for Wired Room, Sound Board, Switches, and Seeds and Nests.
- **Starter lesson intent declarations (December 6, 2026, sixth batch)**: **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, declared and checked key and move lessons for Room to Room, Three Tokens, Say the Word, Show the Count, and Sounds and Music.
- **Starter lesson intent declarations (December 6, 2026, seventh batch)**: **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, declared and checked movement lessons for Maps Within Maps.
- **Starter lesson intent declarations (December 6, 2026, eighth batch)**: **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, declared and checked the jump lesson for Colors That Work. These declarations describe existing bot routes and leave game content unchanged.
- **Starter lesson intent declarations (December 6, 2026, ninth batch)**: **OpenAI Codex (gpt-6.1-sol)**, directed by Lewis Moten, declared and checked movement lessons for Near and Far and Rooms on One Map. These declarations describe existing bot routes and leave game content unchanged.

- **Source documentation review (part 16)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the desk-buddy, disk-box, phone-viewer and outside-window READMEs against the source and corrected disk entry points, label-loading scope, Eject ownership and phone-thumbnail imports. The desk-buddy and outside-window READMEs needed no correction. No implementation or third-party material changed.

- **Source documentation review (part 14)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the shared VGA, Integrator, Block Designer and Monster Maker READMEs against the source and clarified that the Block Designer loads palettes and remaps block pixels rather than editing palette files, and removed an incorrect XOR claim about Integrator links. The shared VGA and Monster Maker READMEs needed no correction. No implementation or third-party material changed.
- **Source documentation review (part 15)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the Character Maker, Graphics Image Reader, hex editor and registration READMEs against the source and clarified sequence settings and registration startup ownership. The image-reader and hex-editor READMEs needed no correction. No implementation or third-party material changed.

- **Source documentation review (part 13)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the retro text, picture-viewer, desk-mug and framed-certificate READMEs against the source and clarified which mug-art modules use DOM and canvas APIs and when image-based badge tests are skipped. The other three READMEs needed no correction. No implementation or third-party material changed.

- **Source documentation review (part 11)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the Linux, Mac, Windows and Assistant READMEs against the source and clarified Linux metadata ownership, the Assistant's PNG encoder, text-archive limits and bounded repair attempts. The Mac and Windows READMEs needed no correction. No implementation or third-party material changed.
- **Source documentation review (part 12)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the recorded-phone, motor-sound, DOS Configure and save-data READMEs against the source and clarified the Configure recreation, text-edit cancellation, help text, save-start selection and test coverage. The two audio READMEs needed no correction. No implementation or third-party material changed.

- **Source documentation review (part 10)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the achievements, Library, courier and rubber-chicken READMEs against the source and clarified grade recording, card layout, transcripts, mail delivery, capsule identifiers and story triggers. No implementation or third-party material changed.

- **Source documentation review (part 9)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the art-course, Programmer's Guide, Specials and toy-safe READMEs against the source and clarified module ownership, citation checks, availability rules and saved-money accounting. No implementation or third-party material changed.

- **Source documentation review (part 8)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the SEO, challenge foundations, tin-heart and development-log READMEs against the source and clarified entry points, guest-state limits, completion rules and logging scope. No implementation or third-party material changed.

- **Source documentation review (part 7)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the imported-game, walkthrough, score-trophy and Cast READMEs against the source and clarified fingerprints, storage limits, replay and export requirements, score accounting and stage controls. No implementation or third-party material changed.

- **Source documentation review (part 6)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the media, privacy, archive-fetching and Credits READMEs against the source and clarified recording formats, inventory checks, fetch selection and simulated modem timing. No implementation or third-party material changed.

- **Source documentation review (part 5)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the input, file-format, engine and hosted-player READMEs against the source and clarified input events, codec scope, timing estimates, build output and save behavior. No implementation or third-party material changed.

- **Source documentation review (part 4)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the project files, Saves & scores, audio and sound-settings READMEs against the source and clarified package ownership, damaged-copy limits, save actions and recorded-voice settings. No implementation or third-party material changed.

- **Distribution, Community and release documentation review (part 3)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked four more guides against the source and clarified split game ZIPs, DOS naming, Community metadata and contribution links, and release checks and writes. No implementation or third-party material changed.

- **Public documentation review (November 12, 2026)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, checked the embedding, web player, editor and workspace guides against the source and clarified file lookup, consent, save identities, checkpoints and build preparation. No implementation or third-party material changed.
- **Source README ownership clarification (November 12, 2026)**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, clarified the owning source areas for native download wrappers, notices and the EPUB ZIP writer. No implementation or third-party material changed.
- **AI setup landscape fit (November 12, 2026)**: Hermes Agent running OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, adjusted the short-landscape grid and added a browser layout regression. No new third-party material or game assets were added.
- **Carl keyboard traversal (November 12, 2026)**: Hermes Agent running OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added Enter as an alternate buzz key, a basic-key walkthrough and keyboard regressions. Existing art, music and extra controls are preserved.
- **DAST invalid game IDs (November 30, 2026)**: Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten, made the DAST command reject an invalid game ID before it prepares or writes any output, with a regression test that a rejected run leaves earlier reports unchanged.
- **Keyboard sweep 2 (November 12, 2026)**: Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten and continuing a draft by Hermes Agent running OpenAI Codex (GPT-6.1 Sol), added Enter as a second key for rising right in Loaf #13 and for rebooting a board in Ohm Sweet Ohm, with a basic-key bot route and regression tests. Existing art, music and extra controls are preserved.

- **Camera log for progress shots (November 13 to 14, 2026)** (`web/packages/tools/src/kit/cameraLog.ts`, the games' `tools/shots.ts`): **Claude Fable 5.2** (Anthropic), directed by Lewis Moten, wrote the camera log that reads the screen's real position from the engine during a bot run, after its review of that day's game changes found the old 120-pixel guess wrong after vertical scrolling; **Claude Sonnet 5.5** (Anthropic) finished it with a test and docs.
- **Verified finding fixes (November 11, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added input bounds, backup authentication and credential checks, MCP file-access and read-only checks, atomic save updates, download consent and cancellation, and regression tests. No new third-party material or game assets were added.

- **Short landscape dialogs (November 10, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added landscape layouts for phone dialogs using the existing forms and previews. No new third-party assets or game content were added.

- **Entry loading (November 10, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, deferred home demo file inspection and playback, split optional title rendering, screenshot encoding, registration panels and gamepad controls, and separated FLAGS help from file-list metadata, with regression tests.

- **Source area documentation (November 10, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, documented the Graphics Image Reader layers and completed the source README index.

- **Keyboard walkthrough report** (`games/kit/keyAccess.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, clarified press percentages, keypad-diagonal counts and recording limits, with regression tests. OpenAI Codex also fixed and tested reporting for missing recordings and recordings without key-down events.
- **Performance map measurement** (`web/scripts/perfTrace*.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added map-content readiness, cold-load cache isolation and regression tests. No third-party code or game assets were added.

- **Walkthrough bot planning**: **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, revised gate dependency planning, jump discovery, search states, and regression tests.

- **Pocket Player host hardening**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, added deterministic reader-failure probes, source-slice error-path regressions, and reproducible per-level host frame profiling. Host timings are not CYD measurements.
- **Livestream follow-up tools and booklet contents**: **OpenAI Codex (GPT-6)**, directed by Lewis Moten, implemented measured Technical Reference contents, development refresh progress and admission control, update labels and regression checks. No new game assets or third-party material were added.

- **Cooperative relay and challenge foundations**: **OpenAI Codex (GPT-6)**, directed by Lewis Moten, wrote the printable activity, descriptor, guest-state seam, design and tests. The relay uses this project’s existing Teddy manual and hint-book route; no new game content or third-party assets were added.

- **RSD Game-Maker 1.0–3.0** (1991–1995): Recreational Software Designs: G. Andrew Stone,
  G. Oliver Stone, Oliver Stone Jr. and Joan Stone. Source released under the MIT License
  by Andy Stone in 2014.
- **Peter (Pete) Savage** wrote Game-Maker's Sound Blaster voice-file routines
  (`code/GM/SOUNDC.C`) and joystick routines (`code/GM/JSTICKC.C`, `code/GM/JSTICKA.ASM`),
  and the Sound Designer's digitized speech with Andy Stone (`code/GM/SNDEDIT.C`).
- **This fork**: Lewis Moten.
- **Pocket Player text-page redraw and resistive slide fixes**: OpenAI Codex, directed by Lewis Moten, implemented the firmware changes and host regressions.
- **Pocket Player "How to hold it" hands** (in the gamemaker-pocket repository: `art/hand-left.svg`, `tools/svgHand.py`, `src/handshape.h`, `src/handdraw.h`): the hand art was generated with **ChatGPT's image generation** (OpenAI) from Lewis Moten's prompts and shaping, as a vector file; **Claude** (Sonnet 5.5, Anthropic) converted it to firmware polygons (`tools/svgHand.py`) and wrote the drawing code, and chose the mint-green coloring.
- **Pocket Player boot splash, category icons and title-screen previews** (`web/scripts/pocketArt.ts`, gamemaker-pocket `src/splash*.h`, `icons_data.h`, written by `pocketArt.ts`, `web/src/export/pocketThumbnail.ts`): **Claude** (Sonnet 5.5, Anthropic), directed by Lewis Moten, drew the 19 small category icons in code and wrote the generator and the boxed-down preview scaler. The splash is the last full frame of this project's own Sandbox sting (`games/kit/sandlogo.ts`). The Bizarre icon is the rooster in blue spectacles from the top of The Bard of Bizarre's logo (`web/public/bbs/BARDLOGO.GIF`, made with **DeepAI**), redrawn by Claude as 16x16 pixel art; no other third-party art was added. Claude (Sonnet 5.5) also drew the title bar's Search and Settings icons and the Starter tiles' text captions (`src/picker_draw.h`).
- **PLAYGAME 286 audio measurements** (`tools/dosbox-286/measure_*.py` and
  `docs/research/playgame-music-286-results.md`): Hermes Agent using **OpenAI Codex
  GPT-6.1 Sol**, directed by Lewis Moten. The measurement tools use external NumPy
  (BSD), optional Matplotlib (Matplotlib License, PSF-based) for measured plots,
  and DOSBox-X by the DOSBox-X Team (GPL); none of those dependencies is bundled.
  The DRO decoder follows DOSBox-X's published `RawHeader`/`Capture` format.
- **The web port**: written with **Claude Opus 5.5** (Anthropic), covering both the
  _1994 desk_ (the recreated PC, DOS prompt, Game-Maker's VGA designers, the BBS) and the
  _modern web_ editor and player. AI assistance did most of the porting and code
  generation: reading the original C source, writing the TypeScript, building the Sandbox
  Software games in code, and testing them, directed and reviewed by Lewis.
- **Helpers from October 30, 2026**: **Claude Sonnet 5.5** (Anthropic) runs as Claude Opus
  5.5's helper agents. Opus plans the work and briefs each helper, Sonnet does it, and Lewis
  directs both. **Claude Haiku 5.5** (Anthropic) also runs inside Claude Code for small
  background chores (from November 7, 2026); nothing it made ships. Its first jobs were the guided tour's "What's in the box" chapter and fixes to
  the game builds. It also drew Teddy's Forte Locks toy safe on the desk (`web/src/fortKnox/`: the
  safe, its dial and the dog treat store inside), from Lewis's description of his childhood
  bank. It also built the Starter Ride Along (`games/ride-along/`: its pictures, levels, song,
  signs and bot). Notes kept for Lewis stay out of the repository.
- **Hermes OpenAI Codex GPT-6.1 Sol** (OpenAI), directed by Lewis, revised Slow Computers' crowd layout and cutaway cave pixels, its lesson notes and its gameplay regression checks (`games/slow-computers/`). The original game credits remain.
- **First-load boundaries and regression checks**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, separated editor routes from the home page. No game content, patch values or export formats changed.
- **All Mine high-score achievement**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, implemented stored-table detection, player/desk integration, reset persistence and tests, and selected an existing checklist block through the badge generator. The source artwork retains its original credits; no new game artwork was drawn. OpenAI Codex fixed and tested Reset when game enumeration fails.
- **DOS installation support**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, wrote the DOS batch installer, installation instructions, optional whole-file floppy layout script, export-only loading boundary, printable disk-label installation text and regression tests. OpenAI Codex corrected the printed command sequence and tested the label painter. Original game and DOS runtime files retain their existing credits.
- **Picture review helper packaging**: **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, moved the existing DAST image helpers and regression tests into the tools package and documented their public imports. The original algorithms and artwork retain their credits. OpenAI Codex (GPT-6.2 Astra) corrected DAST output ownership checks, game ID parsing and narrow-screen report layout and wrote their regression tests.
- **Slide and Drift title demo**: OpenAI Codex (GPT-6.2 Astra) corrected the recording length and added the landing check and regression test.
- **Technical Reference review**: **OpenAI Codex (GPT-6)**, directed by Lewis Moten,
  revised the booklet and cited Programmer's Guide chapters, drew static inline SVG byte,
  bit, wrapping and fade figures, and checked worked examples against non-secret Sandbox
  game files and the original source. Pixel grids reproduce this project's TEDDY artwork.
  CMF and VOC are Creative Technology Ltd. formats; original references are the Sound
  Blaster Developer Kit's Creative Music File and Creative Voice File documentation.
  The descriptions and figures here are original; no specification prose or diagrams
  are quoted or reproduced.
- **Reviews and a sounding board**: Lewis has also had **ChatGPT-6.1 Sol** (OpenAI) review
  the fork, TURBO BUTTON and the games' content, and talked ideas through with **Google
  Gemini 3** (Google): 1990s nostalgia and his own memories, the home-office supplies of the
  time, how the CMF music format worked, what came in a 1990s software box, how a save editor
  might look, and ways to get more out of a game. Gemini 3 drew the ASCII-art can in
  LUNCHMEAT's flood on The Sofa (`web/src/retro/bbs/sofaSpam.ts`). What they suggested came
  to the project as notes and ideas, through Lewis.
- **Dialog accessibility checks and fixes**: **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, added dialog naming, phone-layout regressions, expanded browser audit coverage, and live-announcement routing, progress and terminal-outcome fixes with regression tests. The same agent added contextual DOS-capacity explanations and regression checks for monster sets, generated map monsters, and block sets.
- **Headless PLAYGAME audio capture** (`tools/dosbox-286/`): capture scripts, tests, and documentation implemented and verified with **Hermes Agent using OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten. DOSBox-X is an external tool by the DOSBox-X Team; no emulator binaries or source are bundled. OpenAI Codex corrected the staged DOS configuration size, streamed the final WAV checksum, and added regression tests for both changes.
- **OpenAI Codex** (through Visual Studio Code, directed by Lewis): from October 27 to 30,
  2026, while Claude was out of its weekly tokens, Codex worked on the fork with four OpenAI
  models, by Lewis's account of when he switched between them (the commits carry only a
  "Co-authored-by: Codex" line, so the hand-over times are approximate):
  - **GPT-6.0** and **GPT-6.1 Sol**, until about 6:30 p.m. on October 30, did most of it: the
    editor, map, palette and Integrator features, achievements, the BBS callback signup,
    FASTPLAY, per-game ZIPs and the npm packages listed below. Which of the two made which
    change was not recorded.
  - **GPT-6 Astra**, from about 6:30 to 7:15 p.m.: the continuous course maps and the
    fictional hint line.
  - **GPT-5.6 Terra**, from about 7:15 p.m.: rebalanced the score values of seven Sandbox and
    Bard games (and one game's gold), Teddy's piggy bank, detecting dedicated palette color
    areas, finer map zoom, and grouped duplicate map arrivals.

  Codex made no new levels, art, music or story text for the games. The entries below that say
  "OpenAI Codex (GPT-6)" are part of the same work.

- **Integrator return-path layout** (`web/src/editor/editors/integrator/integratorLayout.ts`): bounded ending placement and return-copy regression tests implemented with **Hermes / OpenAI Codex GPT-6.1 Sol** (OpenAI), directed by Lewis Moten. Game files and runtime scene links are unchanged.
- **Build runner interruption recovery** (`scripts/build-games.mjs`, `scripts/child-signal-retry.mjs`)
  and its regression tests: implemented with **Hermes Agent running OpenAI Codex GPT-6.1 Sol**,
  directed by Lewis Moten. No game content or generated disk formats changed.
- **Repository merge gate, worker bootstrap and branch triage** (`scripts/`): implementation,
  regression tests and documentation made with **OpenAI Codex (GPT-6)**, directed by Lewis Moten.
- **Courier C99 library, local nightly validation, task records, Pocket heap audit and theme check** (`hardware/courier/`, `scripts/nightly.py`, `scripts/task-records/`, `pocket-heap-audit.py` (now in gamemaker-pocket), `web/scripts/themeCheck.ts`): code, tests and documentation made with **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten. The courier library is dependency-free C that reads and writes this project's own capsule format and is checked against this repository's TypeScript implementation; the others are development tools and ship in no download. No game content or generated disk formats changed.
- **The npm engine package** (`web/packages/engine/`): extracted and documented with
  **OpenAI Codex (GPT-6)** through Visual Studio Code, directed by Lewis, from this fork's
  existing TypeScript web engine.
- **Editor extensions and character auditions** (`web/src/editor/`): native frame
  painting, live scenery previews, resource selection improvements, asset galleries,
  native file copy/paste and Integrator file scoping, repeating map
  viewports and seam-aware editing tools, audition code
  and its short playful UI lines were implemented with **OpenAI Codex (GPT-6)**,
  directed by Lewis Moten. Auditions read artwork from the selected source game;
  that artwork remains the work of its credited authors.
- **First-run hardware setup and FASTPLAY** (`web/src/player/`, `web/src/retro/hacks/fastPlay.ts`): browser setup controls, remembered per-game choices, the BBS utility, regression checks and playful UI lines implemented with **OpenAI Codex (GPT-6)**, directed by Lewis Moten. The original PLAYGAME configuration flow in `code/GM/PLAYGAME.C` is the behavioral reference; no original DOS files are changed.
- **Incremental JPEGs and interrupted BBS picture transfers** (`web/packages/engine/src/formats/jpeg.ts`, `web/src/retro/bbs/`): completed-MCU visibility, atomic scan refinements, verified-prefix transfer handling, viewer cleanup and regression checks implemented with **OpenAI Codex (GPT-6)**, directed by Lewis Moten. JPEG syntax follows [ITU-T T.81 (1992)](https://www.w3.org/Graphics/JPEG/itu-t81.pdf) ([Archived JPEG specification (ITU-T T.81)](https://web.archive.org/web/20261106030330/https://www.w3.org/Graphics/JPEG/itu-t81.pdf)), by CCITT/ITU and the Joint Photographic Experts Group. The existing AC-refinement procedure identifies libjpeg as its algorithm reference (Independent JPEG Group, Thomas G. Lane and contributors; [IJG License](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/README.ijg) ([Archived IJG license](https://web.archive.org/web/20261013120606/https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/README.ijg))). This software is based in part on the work of the Independent JPEG Group. The tiny test images are original program-generated color patterns encoded locally with libjpeg-turbo 3.2.0's cjpeg ([IJG and BSD-style licenses](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/LICENSE.md) ([Archived libjpeg-turbo licenses](https://web.archive.org/web/20261107095357/https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/LICENSE.md))); no encoder source or binaries are bundled. The ZMODEM simulation follows Chuck Forsberg/Omen Technology's [1988 protocol description](https://techheap.packetizer.com/communications/modems/zmodem8.html) ([Archived 1988 ZMODEM protocol description](https://web.archive.org/web/20261122125104/https://techheap.packetizer.com/communications/modems/zmodem8.html)): damaged subpackets are rejected instead of painting invented pixel corruption. These publications are references; their text and diagrams are not bundled.
- **Continuous course maps** (`web/src/manual/printables/levelCourseSvg.ts`): shared-coordinate image assembly and map annotations implemented with **OpenAI Codex (GPT-6)**, directed by Lewis Moten. Game artwork retains its existing authors and credits.
- **Fictional hint line** (`web/src/desk/room/phone/hintBill.ts`, `hintLine.ts`): local elapsed-time accounting, backup integration, phone menu and cancellation, achievement, original Teddy dialogue and regression tests implemented with **OpenAI Codex (GPT-6)**, directed by Lewis Moten. The charges are simulated game data; no payment service is used. The per-minute billing paid up front, the automated game-by-game phone tree (`hintTree.ts`, `audio/phone/hintGames.ts`, hints adapted from each game's own hint book) and the Hint Giant script were reworked with **Claude (Sonnet 5.5)**, directed by Lewis Moten.
- **BBS callback signup** (`web/src/retro/bbs/signup*.ts`): local verified-handle records, simulated incoming modem callbacks, signup flow, tests and playful lines implemented with **OpenAI Codex (GPT-6)**, directed by Lewis Moten. Manual `ATA` answering and `RING` result codes follow the [U.S. Robotics modem command reference](https://ads.usr.com/support/3cxm756/3cxm756-ug/ATCOMS.HTM) ([Archived U.S. Robotics modem command reference](https://web.archive.org/web/20261122125139/https://ads.usr.com/support/3cxm756/3cxm756-ug/ATCOMS.HTM)). This is a behavioral reference; no vendor source, documentation text or modem binaries are bundled.
- **The Programmer's Guide to Game-Maker 3.0** (`web/src/programmersGuide/`) and the 1994 booklet **Technical Reference and Limits**: the research (reading `code/GM`, the sample CD and the shareware archives) and the prose were made by **Claude** (Sonnet 5.5 workers, reviewed by Opus 5.5, Anthropic), directed by Lewis Moten. The original source is the reference and is quoted only in short lines; the numbers are the original authors'. Nothing is copied from RSD's printed manual. **OpenAI Codex (GPT-6)**, directed by Lewis Moten, expanded the file-format and utility-architecture chapters, wrote original byte-layout and launch-flow figures, and checked the worked examples against the supplied files and the engine codecs. The original RSD source and installed sample files are the reference material; their existing MIT notice and authorship remain.
- **Final Curtain's paper spyglass and evidence sheet** (`web/src/manual/printables/spyglass.ts`, `fingerprint.ts`, `sleuthPrints.ts`; the stage door in `games/sleuth/`): the black-ink spyglass drawing, the seeded fingerprint patterns and the stage-door puzzle were written by **Claude Sonnet 5.5** (Anthropic), from Lewis Moten's idea. The prints are hidden with the red-film technique the hint book uses (`redFilm.ts`), after Daniel C. Wilson's "red reveal" (danielcwilson.com/blog/2018/02/optical-fun-red-reveal/ ([Archived Daniel C. Wilson’s red reveal article](https://web.archive.org/web/20251130000240/https://danielcwilson.com/blog/2018/02/optical-fun-red-reveal/))); no code was copied from it. No third-party artwork or fingerprint data was used.
- **The Specials** (limited-time games, about.json `"series": "special"`): `games/thank-you-parade/` (The Thank-You Parade: its screen-printed poster look, Penny the drum major and her band, Marge the crop duster pilot and her banner, Gigi and the Ridgemont band, the llama rescue, the veterans with their scorecards, fifteen levels (3.2: Crosswalk Corner, Frost Lot and The Clock Tower, made by Claude Sonnet 5.5), three cartoons and five songs), `games/lucky-cat/` (Lucky Cat: its white-line woodcut look, Midnight the black cat, the 13 lucky charms, the town and the Committee, the crows, Rascal the raccoon and his two levels, seven more levels (3.0: Saucer Alley, Thirteen Steps, The Mirror Shop, Earlier Still; 3.1: The Other Side, Wash Day, The Night Market; made by Claude Sonnet 5.5), two cartoons and six songs), `games/pass-the-pie/` (Pass the Pie: its block-print art, Rory, Mr. Plume the turkey and his kick, its first six streets (later grown to thirteen levels, below), the three cartoons and street cards, the long-table ending and three songs) and `games/mountain-next-door/` (The Mountain Moved Next Door: its trail-guide woodcut look, Tess the trail marker, Old Mossback the mountain and its face, Wisp the little cloud, Nutmeg the squirrel, Mrs. Lin, Mr. Hale and Mrs. Okoro, its first fourteen levels, from a foggy dawn to the next sunrise (later grown, below), two cartoons and four songs), each with its levels, title and cartoons, bot and walkthrough, were first made fresh with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten, on the starter kit's shared helpers. Their 2.0 versions (new art styles, rewritten words and story, new levels and songs, the Mountain's 2.1 fixes) were made with **Claude Opus 5.5** (Anthropic), and the Mountain's 2.2 roof fix with Claude Sonnet 5.5. The Thank-You Parade's 3.0 (five more levels: Bakery Row, Mill Creek, Practice Hall, the Bleachers and the Cannon Truck, a page of story after every level card, the donuts, the street sweeper, the fuses and two more songs) was made with Claude Sonnet 5.5. Their calendar, the Special tab, the desk's floppy and BBS arrivals and SPECIALS.EXE (`web/src/specials/`) were written with **Claude Opus 5.5** (Anthropic). Everything is drawn and composed in code; apart from that one voice line, no third-party artwork or audio was used.
- **The Mountain Moved Next Door 3.0** (`games/mountain-next-door/`): its bolder printed look (the carved woodcut stone, ledges, turf, posts and trail signs, a printer's ink and palette for each time of day, the hand-cut lettering, torn-paper level cards and poster border, the bigger Old Mossback whose eyes follow Tess, ladders, braces and landings that meet what they join, and `tools/joins.ts`) was made with **Claude Opus 5.5** (Anthropic); its three new levels (Gathering Mist, Excuse Me and The Ford), the longer Stepping Stones, Empty Spot, Windy Ridge and Ford, their art, sounds, two songs and bot routes were made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. The mountain's one spoken line ("Oh. Excuse me.", `games/mountain-next-door/src/sound/excuse.wav`) was made with **Pocket TTS** (Kyutai, CC BY 4.0) in a voice cloned from the "Scroobie" sample, lowered four semitones and slowed with `web/scripts/narrate.ts` and checked with OpenAI’s **Whisper**; the model and the sample are not in the repository. Its 3.1 growth pass (three more levels: The Survey Line, The Spillway and The Bell Loft, with their signs, story cards and bot routes, and the Bell Loft's plank, clock face, pendulum and smoke art) was made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. Its 3.2 pass (four more levels: Hale's Orchard, The Lamplighter's Stair, The Records Cellar and The Frozen Tarn, with the windfall apple, their signs, story cards, inks for their times of day and bot routes) was made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. Everything is drawn and composed in code.
- **Stick Man Stars** (`games/stick-man-stars/`): Constellation lines by OpenAI Codex (GPT-6).
- **Stick Man Stars polish** (`games/stick-man-stars/`): **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, added the code-synthesized lighting chime, lit-house confetti, palette-animated ending, quiet garden before Spam Row and regression checks. The original game's credits and thank-you remain unchanged; no third-party artwork or audio was added.
- **Stick Man Stars** (`games/stick-man-stars/`, a Special): its stick-figure hero, the star he picks and throws, the made-up repo houses, confetti and spam bots, four levels from night to dusk, the bot's route, its song "Hill at Night" and its sound effects were made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. Its later notebook-paper look (the ruled night sheet, pencil and crayon art, the forks, tiled signs), its night title palette, the shaky pencil hurt pose and the erase poses, and the jump pose and its bent knees were drawn partly with **Claude Opus 5.5** (Anthropic), directed by Lewis Moten. The four-tine fork redraw was made with Claude Sonnet 5.5. The Main Street range lesson, paper tints and fork ledge were revised with OpenAI Codex. The longer giant fork handle, notebook-page level openings and crosshatched pencil gate surrounds were drawn in code with **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten. The revised path and lantern signs were made with OpenAI Codex, directed by Lewis Moten. Every repo name is invented. Everything is drawn and composed in code; no third-party artwork or audio was used.
- **Pass the Pie 3.0** (`games/pass-the-pie/`): its seven rebuilt levels (the climbs, the relay and boss bars, the chase, the wind and warm-air blocks), Rory's roll toss and the vacuums it stalls, Mr. Plume's combo, the new troublemakers and props (`src/art3.ts`), the bot's route, the reworked ending and the game's five songs and sound effects (`src/song.ts`, `src/sounds.ts`, synthesized in code) were made with **Claude Opus 5.5** (Anthropic), directed by Lewis Moten; its 3.1 art (inked halftone skies, tiled ground, cast shadows and wall shading, `src/dress.ts`) was made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten; its 3.2 levels (Rooftop Potluck, Sensei's Dojo and The Dog Park: their maps, signs, three new inks and the bot's routes) were made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten; its 3.3 levels (Aisle Nine, Doorbusters and The Freezer Raid: their maps, signs, three new inks and the bot's routes) were made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten; its 3.4 face-on poses for Mr. Plume and Rory (standing, kicking and tossing, `src/` art) were made with **Claude Opus 5.5** (Anthropic), directed by Lewis Moten. Lucky Cat 4.0 (harder levels: costlier cracks, paint and crows, shorter fair and market timers, fewer signs, a feather under the crows' watch, and its re-recorded walkthrough) was made with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. No third-party artwork or audio was used.
- **The Noodle Observatory** (`games/noodle-observatory/`, a Special for Monkey Day): Nell, the tin monkey, the pasta ring, the runaway colander, the kitchen, pantry, lens room, loft and roof garden, the bakery's round window, the snowy yards and the night bakery, forty-eight scenes, six songs and the bot and walkthrough were made fresh in code with **Claude Sonnet 5.5** (Anthropic; the first twenty-one scenes) and **Claude Opus 5.5** (Anthropic; the art pass, the rewritten story and the twenty-seven later scenes), directed by Lewis Moten, on the starter kit's shared helpers. Its story and level plan follow a text design written with **Hermes Agent running OpenAI Codex GPT-6.1 Sol** from Lewis Moten's premise. No third-party artwork or audio was used.
- **The Starters** (`games/kit/starter/`; 99 games in the Starters home tab):
  - **The Basics:** `games/first-steps/`, `games/keys-and-doors/`, `games/meet-the-monsters/`, `games/room-to-room/`, `games/coins-and-score/`, `games/breakable-walls/`, `games/walk-the-ground/`, `games/watch-your-step/`, `games/things-that-grow/`.
  - **Moving and Pushing:** `games/power-up/`, `games/throw-it/`, `games/many-weapons/`, `games/inventory/`, `games/health-and-hearts/`, `games/momentum/`, `games/jump-boots/`.
  - **Worlds That Push Back:** `games/slippery-and-bouncy/`, `games/gravity-on-gravity-off/`, `games/swim/`, `games/gusts/`, `games/drop-down/`, `games/quicksand/`.
  - **Changing Your Hero:** `games/kit-moves/`, `games/home-keys/`, `games/duck/`, `games/choose-hero/`, `games/take-the-wheel/`.
  - **Foes and Bosses:** `games/boss-hits/`, `games/boss-phases/`, `games/giant/`, `games/who-wins/`, `games/short-lived/`, `games/follower/`, `games/searchlight/`, `games/flock/`.
  - **Telling a Story:** `games/say-something/`, `games/pictures-and-cartoons/`, `games/sounds-and-music/`, `games/sound-board/`, `games/day-night/`, `games/same-house/`, `games/voice/`, `games/cutscenes/`, `games/title-demo/`, `games/colors/`.
  - **Putting It Together:** `games/beat-the-clock/`, `games/countdown/`, `games/warning-first/`, `games/flash-safe/`, `games/one-more-try/`, `games/teach-test-twist/`, `games/block-brains/`, `games/puzzle-room/`, `games/spend-it/`, `games/kits-shop/`, `games/your-first-game/`.
  - **Wiring and Puzzles:** `games/switches/`, `games/three-tokens/`, `games/and-gate/`, `games/secret-doors/`, `games/show-the-count/`, `games/dice/`, `games/word-lock/`, `games/power-ladder/`, `games/special-counters/`.
  - **Bigger Worlds:** `games/scroll/`, `games/many-rooms/`, `games/diagonal-wrap/`, `games/blocks-budget/`, `games/near-far/`, `games/very-far/`, `games/overhead/`, `games/town-links/`.
  - **Drawing with Blocks:** `games/road-tiles/`, `games/shore/`, `games/twinkle/`, `games/flicker/`, `games/lights-out/`, `games/color-doors/`, `games/shadows/`, `games/beams/`, `games/lightning-bugs/`, `games/fireworks/`, `games/leaves/`.
  - **Weather:** `games/heat-waves/`, `games/lightning/`, `games/rain/`, `games/snow/`. Rain on the Path's new rain and puddle pixels, palettes, lessons, code and original FM music were made with **Hermes / OpenAI Codex GPT-6.1 Sol** (OpenAI), directed by Lewis Moten. Its finer near-and-far rain, the house with roof splashes and a spout into a rain barrel, the puddles that splash when stepped in and the synthesized SPLASH.VOC were made with **Claude (Sonnet 5.5, Anthropic)**, directed by Lewis Moten. Shared Starter assets and builders retain their existing credits below.
  - **Showcase Tricks:** `games/dialog/`, `games/popups/`, `games/scripted/`, `games/parallax/`, `games/horizon/`, `games/beltway/`, `games/corner-view/`, `games/slow-computers/`, `games/under-the-hood/`, `games/around-the-room/`, `games/ride-along/`.
  - **Graduations** (a stage's Starters, then its honors; not in the Starters groups, not listed on the site yet): `games/graduation-basics/`, `games/graduation-moving/`, `games/graduation-heroes/`, `games/graduation-story/`, `games/graduation-wiring/`, `games/graduation-blocks/` and the finale `games/graduation-diploma/`, which share `games/kit/starter/graduation*.ts` (Doc Leo is the tune-up game's drawing, `games/tuneup/src/sprites/leo.ts`, recolored for the Starters' palette; the audience is the helpers' look swapped into the hero's head, and Cast guests in every other seat: Teddy and Gwinn from the Teddy game's sprites, Sir Reginald the rubber chicken (Tune-Up's), Mystery Robot Joe, Watt, Teenage Lewie, Carl, the third goat from the left, the mustard seed, Loaf #13, Brother Camel and Shakespeare from their own game sprites in `web/public/cast/sprites.json` (the games they come from are credited in their own lines), and in the finale also the Easter egg and the tin heart, each redrawn into the hall's palette by nearest color; each hall seats a different eight, the finale all fourteen).

  Graduation hall framing, visible falling confetti and regression checks were revised with **Hermes / OpenAI Codex GPT-6.1 Sol** (OpenAI), directed by Lewis Moten. Existing character art, music and original game design retain their credits above.

  **OpenAI Codex** (OpenAI), directed by Lewis Moten, applied and checked the group-band arrangements for 39 existing 8-bar Starter songs, retaining their original tunes and using the original B sections supplied by Claude. No third-party music was used. Each changed game credits this arrangement.

  **OpenAI Codex** (OpenAI), directed by Lewis Moten, composed original songs for Countdown, Warning First and six graduations, and new B sections and group-band arrangements for Beat the Clock ("Tick Tock") and Graduation: First Steps ("Up the Aisle"). All ten scores use the existing Starter bands; no third-party music was used. Each game credits this music.

  The shared palette, block set, sign blocks, hero, monsters, screens, song and sounds, First Steps', _Keys and Doors_', Meet the Monsters' Room to Room's, Coins and Score's and Power Up's levels, lock blocks, the mint gumdrop and star monsters, Throw It's thrown star, sparkle and grump, _Health and Hearts_' heart and extra-life face, Say Something's friends, speech bubbles and talks, Beat the Clock's bar, clock face, gate and clock door, Switches' levers, dotted planks and pools, _Gravity On, Gravity Off_'s top-down block set and Kit's four-direction top-down pictures, Sounds and Music's money bag, notes and two songs, Your First Game's levels, title and Make it yours guide, Who Wins?'s levels, red crowned gumdrop and mint, purple and red foes, Pictures and Cartoons' framed paintings, easel and the BLOOM cartoon (a seed, sun, daisy and Kit, drawn frame by frame in code), Smash It's crates, rubble, stuck coin and spinning gems, Big Bug's beetle stages and the arena title look, Warning First's fog vents, fog and flickering planks, Day and Night's sun that is a moon, windows, lanterns, stars, gates, three palettes and song, The Same House's street fronts, house and tower room, seven palettes, house numbers, title picture and song, Here Today's bubble, sleepy and awake gumdrops and song, Three Tokens' purple tokens, gates and circuit-board title look, Rooms on One Map's colored room bricks, Overhead's room furniture, outdoor blocks, house, shop, four-area title map and song, Many Weapons' pouches, flame, frosty grump and song, Everybody Talks' speech-bubble cards, talk layout, neon title and song, Diagonal Wrap's edge-marked roads and two-block hedges, Score Popups' coins, gem, box and hand-drawn numbers, Boots and Jet Pack's blue boot-charge bubbles and song, words and manual, Round and Round's truck, sliding scenery strips, loop track, car and lap lamps, and the play-testing bot were written fresh with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. Everything is drawn and composed in code; the sign letters are the PC's 8x8 font already credited above (the arrows are drawn). No third-party artwork or audio was used.

  **Snow Trails** (`games/snow/`): new snow pixels, level design, words, code and tests made with **Hermes Agent using OpenAI GPT-6.1 Sol**, directed by Lewis Moten. It reuses the shared Starter kit's hero, signs, screens and sounds, and Twinkle, Twinkle's public-domain French tune arrangement, credited above; no Snowbound artwork is copied.

  The four voice clips in Out Loud (`games/voice/src/voices.ts`) are not recordings and used no text-to-speech model: a small formant synthesizer written for the game (two resonant filters per vowel) hums a few syllables of nonsense, in code, with no third-party code or data. Claude Sonnet 5.5 (Anthropic) wrote it, directed by Lewis Moten.
  Out Loud's sound-waves monster (`games/voice/src/waves.ts`), which stands at level 3's speaker for as long as its goodbye clip plays, was drawn in code from the game's own speaker art by Claude Opus 5.5 (Anthropic), directed by Lewis Moten. No third-party material was added.

- **FLAGS.EXE** (`web/src/retro/hacks/flags*.ts`): the debugging utility that lists, sets, clears, resets, backs up and restores the desk PC's remembered browser state, its BBS Warez listing and tests, written with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. OpenAI Codex fixed and tested how FLAGS echoes unknown names. OpenAI Codex (GPT-6.1 Sol) fixed and tested Courier reset and backup/restore coverage for mail and stamps kept only for the visit after a refused storage write.
- OpenAI Codex (gpt-6.2-astra) corrected SAVEHACK.DOC’s description of how the egg inspector uses saved games.
- **DOS clock shortcuts** (`web/src/retro/dos/`): named room times, command help, and clock regression checks implemented with **OpenAI Codex (GPT-6)**, directed by Lewis Moten.
- **Website game ZIP distributions** (`web/scripts/gameArchive.ts`, `web/src/project/hostedZip.ts`): the reproducible DOS distribution builder, shared browser ZIP loading, permanent links and Vite serving were implemented and verified with **OpenAI Codex**, directed by Lewis Moten. Original game data stays intact; DOS runtime and game notices travel in each archive.
- **The npm archive utilities** (`web/packages/archives/`): the fork's ZIP codec and portable game import discovery, consolidated and verified with **OpenAI Codex (GPT-6/6.1)** under Lewis Moten's direction. The underlying code was written with **Anthropic Claude Opus 5.5**. Compression uses platform streams; no third-party archive library is included. The package carries its own license and notices.
- **The npm development toolkit** (`web/packages/tools/`): extracted, packaged and verified with **OpenAI Codex (GPT-6/6.1)** under Lewis Moten’s direction, using this fork’s format codecs, drawing and audio builders, and reference simulation. Game-specific assets stay in the consuming projects. The self-contained npm workspace migration was implemented and verified with OpenAI Codex (GPT-6.1).
- **Added to the site in October 2026**, also written by **Claude Opus 5.5** as Lewis
  directed, from no one else's code, art, data or recordings: the desk modem's line speeds
  and the handshake sounds you hear for each (see "Modem sounds" below); TERMINAL's TTY calls
  with Mrs. Novak (see "TTYs" below); the Sandbox BBS's door game, TIC-TAC-TOE BY MODEM, and
  its make-believe opponent SCROLLMASTER; the printable World Map and Level Maps, drawn from
  each game's own files; the editor's level check, its generators (the maze, the one-click
  fixes, the block-art helpers) and its walkthrough bot (see "The level check" below); opening
  games that other sites link to or send (`web/src/linkIn`, `docs/embed.md`); the new
  opening of Teddy's Theme (`games/kit/teddyTheme.ts`), an original tune for the Teddy games;
  and the "Made with Game-Maker: Sandbox Edition" opening stings the editor offers new games
  (`games/kit/madewith.ts`, shipped as `web/public/opening/madewith.fli` and `.gif`, ray
  traced like the Sandbox Software sting, and the three flat ones `games/kit/madewithMore.ts`
  draws: block by block, wipe and typewriter, `web/public/opening/mw*.fli`; the editor's
  "Classic RSD" choice copies RSD's own `RSDTBOX.FLI` from the CD instead), the "PRESENTS" card the editor draws for a
  game's maker (`web/src/editor/tools/opening`), and _TURBO BUTTON_, the site's 1990s-style
  game magazine (`web/src/manual/magazine`): its words, layout and drawings, with screenshots
  of the games, the desk and the site themselves and its interview with Lewis drawn from his own account in
  `docs/history.md`; The Ultimate Owner's Guide (`web/src/manual/ultimate`), including its BBS file-size
  advice, download-time table and compression diagrams (including generated BBL/FLI examples) written and drawn in code with **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten (archive syntax checked against PKWARE’s 1993 PKZIP 2.04g help
  and Robert K Jung’s April 1993 ARJ 2.41 manual, both copyrighted by their authors); and the desk's
  props, drawn in code: the GRAVITAS game pad, the ILLOGITECH speakers and their SOUND BOASTER
  switch, the mugs (each badge made from a game's own files or the BBS's ANSI art) and the mouse
  pad prints. Like everything else added here they are under
  the MIT License, so the games they open can carry them anywhere.
- **TURBO BUTTON’s sound IRQ tip** (`web/src/manual/magazine/sections/mailBag.ts`): written with **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, from his report of music playing while .VOC effects stayed silent until the game’s IRQ matched the Sound Blaster’s. Existing magazine credits remain.
- **DOS installation lesson** (`web/src/manual/ultimate/installScript.ts`): the original Chapter 18 prose, DOS 3.3 batch example, SANDBOX/source-root `A:INSTALL` follow-up and listing guards were written with **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten. Its Snowbound label figure is a Chromium render of the existing `desk/disks/diskLabel.ts` label with an installation footer, using Snowbound’s own scene and hero; existing game artwork credits remain. Compatibility was exercised with MS-DOS 3.30 in Jeff Parsons’s MIT-licensed PCjs emulator; no emulator or DOS binaries are distributed here.
- **TURBO BUTTON’s Help Desk tips** (`web/src/manual/magazine/sections/mailBag.ts`): written and corrected with **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten. His sound setup already used IRQ 7 on both sides; sound/music set to None was the cause. The Escape advice follows PLAYGAME’s checks before and after the fade, and the video advice concerns CONFIG’s SVGA type. Existing magazine credits remain.
- **Lewis's DOSBox screenshot** of A Fly Named Carl's garbled title (his own capture, taken while
  testing the games in real DOS) illustrates "Where Game-Maker Runs Out" in The Ultimate Owner's
  Guide (`web/public/ultimate/carl-dos.webp`, cropped to the game screen and scaled to 320 × 200),
  and _TURBO BUTTON_'s feature "Bugs Only DOS Could Find" (`web/public/magazine/dos-carl.webp`,
  cropped to the game screen at the size DOSBox drew it). It is source material from Lewis,
  shared under the same terms as the rest of this fork.
- **Pictures and recordings made by scripts in this repository** (`web/public`), all under the
  MIT License like the games they show: the Cast page's pictures (`cast/`, drawn from the games'
  built files by `web/scripts/castArt.ts` and `castSprites.ts`); the gameplay frames behind box
  shots and manual pages (`frames/`, `web/scripts/shotFrames.ts`); the 1200 × 630 social preview
  `og-image.png` (`web/scripts/ogImage.ts`); the app icons (`icon.svg` and the PNGs made from
  it, drawn for this project as a block grid); the magazine's screenshots of the site, its
  editors and the desk (`magazine/`, `web-*.webp` and `desk-1994.webp`), its three turned box renders (`box-*.webp`) and its renders of made-up 1995 web pages (`oldweb-*.webp`, drawn by `web/scripts/oldWebPages.ts` and `oldWebShots.ts`, made with **Claude Sonnet 5.5**, directed by Lewis Moten); and the demo recordings
  for CD games that shipped without one (`extras/demos`, recorded and replayed by
  `games/kit/cdDemos/make.ts`; they are not part of the original games). The Credits page's
  small title-screen pictures (`credits/`) are frames of RSD's own Game-Maker title screen and
  of the CD games it names, shown to credit their authors (those frames stay under their
  authors' rights, not the MIT License), and of this fork's own games; the
  BBS picture thumbnails there (`credits/bbs`) are the pictures credited in the paragraph on the BBS pictures.
- **Tricks From the Shareware Authors** (chapter 17 of The Ultimate Owner's Guide,
  `web/src/manual/ultimate/chaptersShareware.ts`) and the archive counts in its "Where Game-Maker
  Runs Out" describe techniques found by surveying community Game-Maker games in the
  [Internet Archive's Game-Maker Archive collection](https://archive.org/search?query=subject%3A%22Game-Maker+Archive+featured+games%22):
  _Blinky 2_, _Blinky 3_, _Ninja Tuck_ and _A-J's Quest_ (A-J Games), _Crystal Mania 4_,
  _Parsec Man 3D_ (Mark Hadley), _Thal's Quest for the Crystals_,
  _Orb: the Derelict Planet_, _Shanna_ (Angelo Felix), _Andy in Asunderland_, _Builder_
  (A-J Games), _Hurdles_ (Roland Ludlam), _Seal Boarders_, and RSD's _Penguin Pete_. The games
  belong to their authors; the guide names them and describes their ideas in its own words, and
  copies none of their art, music, sounds or text.
  Its section "Customizing the player's own words" describes the hex edit found by comparing
  _Builder_'s player byte for byte with the CD's `XFERPLAY.EXE` (its menu words overwritten with
  spaces) and that of A-J Games' unfinished _Rōdïp: Rover of the Deep_ (its status words renamed
  Energy and Failsafes, the high-score words cleared): these two games led this project to map
  every word the player shows, and the earlier players' `GMTITLE.GIF` title card, from the same survey; its table of
  the player's words (`playerWords.ts`) is read from the CD's own `cd/gm/xferplay.exe`. No
  author's player or registration details are copied or named.
  The same two A-J Games players led to the **DOS player customizer**: the integrator's DOS player
  panel (`web/src/editor/editors/integrator/dosPlayer/`) and the desk's `PLAYHACK.EXE`
  (`web/src/retro/hacks/playHack.ts`), which patch a copy of the CD's `XFERPLAY.EXE` within the
  rules their hand edits kept (`web/src/dosPlayer/`), with presets after Builder's blanked menu
  and Rōdïp's renamed status words. Importing a game folder reads such a hand-edited player back
  into the panel; Acord Games' shared player, whose renamed file extensions it recognizes and maps
  back, is only read, never copied. The patch offsets were found in this project's own reading of
  `cd/gm/xferplay.exe` against `code/GM/PLAYGAME.C` and `HISCOREL.C`.
- **MD5** (`web/packages/archives/src/player/md5.ts`) is written from the algorithm's description in RFC 1321
  (R. Rivest, MIT Laboratory for Computer Science and RSA Data Security, Inc., 1992), only to tell
  the CD's `XFERPLAY.EXE` from other files before patching it; no RSA reference code is used.
- **Research: the whole Game-Maker Archive, ideas only.** A second survey read every Game-Maker
  game in the Internet Archive's Game-Maker Archive collection, 271 games in all, with this
  project's own file readers (no program from them was run). Its techniques are described,
  without naming the games, in The Ultimate Owner's Guide's "More from the archive" (chapter 17,
  `web/src/manual/ultimate/archiveTricks.ts`), chapter 4's "The gate is the exit" and "An AND
  gate from monster power", and chapter 5's "Links that misfire", "Many rooms on one map" and
  "Laps round the wrap" (`chaptersPlay.ts`), and in _TURBO BUTTON_'s "Masters, the next disk
  box" (the third page of `sections/masters.ts`). The faults it found in those games shaped the
  Level check's link, missing-part and speed-limit checks (`web/src/editor/check/checks/linkChecks.ts`,
  `missingParts.ts`, `gameChecks.ts`). Ideas only: none of the games' art, music, sounds, text
  or players is copied, and no author, owner or registration detail is named.
  The same survey of the games' music instruments showed which timbres the music editor's presets lacked; six presets (Wobbly Vibes, Soft Reed, Glass Tine Keys, Round Sub, Chime Harp, Wobble Pad) were then designed from the chip's operator settings, written by **Anthropic Claude Sonnet 5.5**. No instrument data was copied.
  A second survey (November 2026) of every archived game's CMF instruments, compared by ear-proxy renders through the engine's OPL2, proposed eight more (Distant Choir, Fuzz Stab, Whistle Lead, Wobble Organ (low), Low Brass Swell, Reed Swell, Steel Clank, Sparkle Bell), also written fresh by **Anthropic Claude Sonnet 5.5**; each differs from every archived and CD patch in at least five of its eleven bytes. No instrument data was copied.
- **Ideas from the same archive in this project's games.** A second survey of the community games in
  the Internet Archive's Game-Maker Archive collection suggested touches to this project's own
  games: _Quest for the Round Tuit_'s tide poles on the Dawdle Flats and _In The Year 2000!_'s
  boarding-ramp countdown, both clocks read from a chain of timed blocks, as the archive's games
  did with block rings and staged lights; and _A Fly Named Carl_'s sugar, a flight meter made of
  the air itself (fresh air costs a counter, and with none left it no longer holds him up), as an
  archive game's sky costs its flight counter; and _Mustard Seed Hustle_'s red laces, an upgrade
  made by sequence order (faster walks placed before the plain ones on the same keys, on only
  while the laces are carried), as an archive game's speed boots work. Ideas only: the blocks,
  art and words are this project's own, and nothing from those games is copied.
- **Research: watching people play Game-Maker games.** Observations from two videos informed
  The Ultimate Owner's Guide (chapters 2–4, 9–12, 15 and 17, `web/src/manual/ultimate/`) and
  _TURBO BUTTON_'s Design Desk letters (`sections/mailBag.ts`), "What Players Hate (and How to
  Fix It)" (`sections/gripes.ts`) and "Readers' Picks: Polish Over Size" (`sections/readersPicks.ts`,
  whose three games are made up): **levelengine**'s livestream
  "[RSD Game Maker Binge](https://www.youtube.com/playlist?list=PLmyqeI1gB83ufUYjoFYJ2WeAMjlJQoq76) ([Archived RSD Game Maker Binge playlist](https://web.archive.org/web/20221014221812/https://www.youtube.com/playlist?list=PLmyqeI1gB83ufUYjoFYJ2WeAMjlJQoq76))" (YouTube, 2020, 34 parts, with
  its viewers' chat), and **Pixelmusement**'s
  "[ADG Episode 250 - Game-Maker](https://www.youtube.com/watch?v=8oy5pXPXxbk) ([Archived ADG Episode 250 watch page (metadata only)](https://web.archive.org/web/20250703134904/https://www.youtube.com/watch?v=8oy5pXPXxbk))" (Ancient DOS
  Games, YouTube, 2018). What made players stuck, quit or grin is retold in this project's own
  words, and every engine claim was checked against `code/GM/PLAYGAME.C` and its port (where a
  video and PLAYGAME disagree, PLAYGAME wins). No material is copied: the videos and the chat
  aren't quoted, no viewer is named, and none of the games' art, music or text is used.
- **The Shareware Shelf** in _TURBO BUTTON_ (`web/src/manual/magazine/sections/shelf.ts`) lists
  the titles, years and makers of the Game-Maker games in the
  [Internet Archive's Game-Maker Archive collection](https://archive.org/search?query=subject%3A%22Game-Maker+games%22),
  fetched from archive.org's public search API by `web/scripts/gameMakerArchive.ts` into
  `web/src/manual/magazine/data/gameMakerArchive.json` (the query and date are in the file).
  Titles only: no files from the collection are copied, and the page doesn't link to them. Its
  companion feature, "Tricks of the Shareware Masters" (`sections/masters.ts`), describes in its
  own words techniques found in the collection's featured games (_Blinky 2_, _Blinky 3_,
  _Parsec Man 3D_, _Ninja Tuck_, _Hurdles_, _Seal Boarders_, _A-J's Quest_, _Shanna_, RSD's
  _Penguin Pete_, and the limits reached by _A-J 3_, _Taken by a Vampire One Night_, _Badman III_
  and _Crystal Quest_), showing none of their art, music, sounds or text.
- **Sandbox Software games** (`games/`): new games made for this fork, built in code into
  real Game-Maker files. "Sandbox Software", its address and its BBS number are fictional.
  The games were written and built by **Claude Opus 5.5**: the code, art, music, sounds and
  text. Many are drawn from Lewis "Lewie" Moten III: his blog writing, photos he provided,
  and conversations about his interests, experiences and hobbies. Lewis directed each game
  and played it as it came together, and his feedback shaped every one. Teddy, Gwinn,
  Doc Leo and THE CHEZ (Lewis's CitiCar) appear as themselves.
- **KEEP IT BRIEF!'s stories** are Lewis's 100 Word Stories, written for **Laurence Simon**'s
  weekly 100 Word Stories challenge on the
  [100 Word Stories Podcast](https://oneadayuntilthedayidie.com/) ([Archived 100 Word Stories Podcast](https://web.archive.org/web/20261010133101/https://oneadayuntilthedayidie.com/)). Each week's topic, shown on
  the game's story cards, was set by Laurence or chosen by the week before's winner, voted for
  by the podcast's writers and listeners; thanks to all of them.
- **The Bard of Bizarre games** (`games/`: Third Goat from the Left, Mustard Seed Hustle,
  Thread the Needle, Brother Camel, Loaf #13, Certified Rat Tickler, Where's the Remote?!,
  A Fly Named Carl, The Great Dairy Reckoning of 3:17 A.M., Cleanse Me, O Loofah, But Leave
  My Soul, I Screamed, She Smirked, Shakespeare in Sweatpants, and Veni, Vidi, Risi! by
  Lewis's group of that name): games made from Lewis's songs and monologues, presented as
  1995 shareware from The Sofa BBS; their shareware fee and address are part of the story,
  and they are free under the MIT License, except the voice clips cut from their recordings
  (see "The Bard of Bizarre recordings" below). The songs' lyrics and monologues were shaped with
  ChatGPT from Lewis's prompts, and their music and vocals were made with Riffusion (one
  service under three names: Riffusion renamed itself Producer.ai, and Google bought it and
  made it Google Flow Music); the games' FM scores are arranged from those recordings, and their
  voice clips are cut from them. The exceptions: Certified Rat Tickler came with no
  recording, so its music was composed for the game by Claude Opus 5.5, as was the music
  under The Great Dairy Reckoning's spoken recording and Shakespeare in Sweatpants' FM score
  (composed from the tempo, key and chords of its recordings' music beds); Mustard Seed
  Hustle's animated cover was made with Producer.ai (Riffusion's later name); the covers of Third Goat from the Left
  and Thread the Needle, Brother Camel were made with Riffusion; the other games' title and
  cover art was drawn for them by Claude Opus 5.5. The Bard's logo (the rooster in
  spectacles) was made with DeepAI, and the Doc Leo photos are Lewis's own. Claude Opus 5.5
  wrote and built the games themselves (code, levels, art and arrangements), directed by
  Lewis.
- **The BBS pictures** (`web/public/bbs`, downloadable from the Sandbox BBS's GIF Gallery and
  The Sofa's GIF area): the photos are Lewis's own (Teddy, Gwinn, the gazebo, the hobo clown
  and Doc Leo, the Dog House library and THE CHEZ), except **CHEZTED.GIF** and
  **THECHEZ2.GIF**, one shot of Lewis holding Teddy in front of THE CHEZ, which was taken by
  **Nicky Foster** of the Front Royal-Warren County Chamber of Commerce as a promotional photo
  of Lewis as one of the sponsors of its upcoming Revitalize or Die Civic Pride Workshop, and
  **COLONIAL.GIF**, Lewis in colonial dress beside George Washington, which was taken by
  **Todd Jones**, Director of Technology, County of Warren, at a Warren County VA250 event, a
  flag retirement ceremony. The Bard logo (BARDLOGO.GIF) was made with DeepAI; the Library's
  printed disk labels for the Bard's games carry it too, its white ground taken out.
- **The desk's posters** (`web/public/desk`): the "Moten Snow-to-Software Operations" poster
  (`moten-snow-to-software.*`) was made with **DeepAI**, on Lewis's paid commercial plan. The
  Doc Leo black-light poster (`docleo-blacklight-*.webp`) was made by **Claude Opus 5.5** from
  two of Lewis's photos of himself, over many rounds of his corrections, with
  `games/kit/scans/blacklight.py` (Python with Pillow and NumPy). Its glance frames, in which
  Doc Leo now and then looks to one side and smiles, were drawn the same way from the same
  photo. The poster's DOC LEO lettering is set in **Phosphate** (Steve Jackaman and Ashley
  Muir; © International TypeFounders, Inc.), a typeface that comes with macOS: only the
  lettering's pixels are in the poster pictures, and no font file is in the repository.
- **The guided tour's voices** (`web/public/tour/voice`): Doc Leo's lines (and Teddy's, when he
  talks) are spoken in voices cloned from **Lewis Moten's own recordings**, made by him, with his
  consent, by
  **Pocket TTS** (Kyutai, [huggingface.co/kyutai/pocket-tts](https://huggingface.co/kyutai/pocket-tts) ([Archived Kyutai Pocket TTS model](https://web.archive.org/web/20261116170646/https://huggingface.co/kyutai/pocket-tts)),
  model weights under the Creative Commons Attribution 4.0 International License, CC BY 4.0),
  in **vlapky**'s ONNX conversion,
  [pocket-tts-onnx](https://huggingface.co/vlapky/pocket-tts-onnx) ([Archived vlapky Pocket TTS ONNX conversion](https://web.archive.org/web/20261013220530/https://huggingface.co/vlapky/pocket-tts-onnx)) (its weights CC BY 4.0, its
  conversion code Apache-2.0). The clips are made on the developer's computer by
  `web/scripts/narrate.ts`, whose engine (`web/scripts/narrate/pocketTts.ts`) is ported from
  vlapky's **pocket-tts-js** (MIT License, Copyright (c) 2026 vlapky; the notice is kept in that
  file) and runs Microsoft's **ONNX Runtime** (onnxruntime-web's WASM build, MIT License,
  Copyright (c) Microsoft Corporation), with ffmpeg for the sound files. The model, the engine
  and Lewis's recording stay on his computer and are not in the repository or any download;
  Pocket TTS's built-in voices are never used. Only the generated clips are committed, and they
  play on the site only (exported games don't carry them).
  The cloned voices speak for Doc Leo (Lewis's own), Joe the night librarian, teenage Lewie,
  Watt and Professor Fiddlesticks, each shifted in pitch and speed. Gwinn's lines are spoken in **Kokoro**'s stock
  "Sky" voice (`af_sky`), pitched up, Dex Dynamo's in its "Puck" voice (`am_puck`), Inspector
  Ada Penn's in its "Emma" voice (`bf_emma`) and Courier Max's in its "Michael" voice
  (`am_michael`), a little faster: **Kokoro-82M**
  by hexgrad ([huggingface.co/hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) ([Archived hexgrad Kokoro-82M model](https://web.archive.org/web/20261116173621/https://huggingface.co/hexgrad/Kokoro-82M)),
  Apache-2.0) in the ONNX Community's conversion, run by **kokoro-js** (Apache-2.0) with Hugging
  Face's **Transformers.js** (Apache-2.0), the **phonemizer** package (Apache-2.0) and ONNX
  Runtime (MIT). These are installed by `npm run voice:setup` into a git-ignored folder outside
  the app's own packages, and the model stays on Lewis's computer.
- **Feelies narration retake (November 30, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, corrected the synthesis spelling of Infocom, added regression tests and regenerated Inspector Penn's line with the existing Kokoro-82M v1.0 Emma voice. OpenAI Whisper large-v3 checked the recording. The voice tools and model retain the credits and licenses above.
- **The wall phone's voices** (`web/public/phone/voice`, on the 1994 desk): every caller's lines
  (Mom, Dad, Grandma, Jenny, Linda, Gus, the 911 dispatcher, the time and weather lines, the Movie
  Line, the ratings council's recording, three answering machines and the Hint Giant of Teddy's Hint Kennel) are
  recorded clips made on the developer's computer by `web/scripts/narrate.ts --lines phone`, with
  the same tools as the tour's voices (above). Dad, the Movie Line and the Hint Giant are spoken in voices
  cloned by **Pocket TTS** (Kyutai, CC BY 4.0) from voice samples kept on Lewis's computer ("olden
  mon", "Snooty Wiz" and "Scroobie", the last also Teddy's tour voice, here a little lower and slower), shifted in pitch and
  speed; Lewis's own voice is not used. The others use **Kokoro-82M**'s stock voices (hexgrad,
  Apache-2.0): `af_heart` (Mom), `af_sarah` (Linda), `am_onyx` (Gus), `af_jessica` (Jenny),
  `af_aoede` (Grandma), `am_liam` (the 911 dispatcher), `af_alloy` (time and temperature),
  `am_adam` (the weather line), `af_kore` (the phone company's recording), `am_fenrir` (the
  ratings council), and `af_river`, `am_eric` and `am_echo` (the answering machines). The phone-line sound
  (a 300 to 3400 Hz band and a little hiss) is made live in the browser. Words with no clip are
  spoken by the browser's own speech. Checked with OpenAI's **Whisper** (MIT).
- **Teddy's and Gwinn's barks** (`web/public/tour/sfx`): Lewis Moten's own recordings of his
  dogs, cut into short clips for the guided tour. Five of the clips are Tune-Up's barks too
  (`games/tuneup/src/sound/barks`, as 8-bit WAVs for its VOCs). The whole recordings stay on
  his computer.
- **THE CHEZ's sound** (`web/src/audio/chez`): tuned to Lewis Moten's own
  recording of his CitiCar, from his YouTube video of a drive to the park. The sound used on the site
  is synthesized in code to match it; no recorded clips ship. Claude (Anthropic) wrote the code.
- **Tune-Up's slide whistle** (`games/tuneup/src/sound/notes.ts` `slideWhistleVoc`): synthesized
  in code for the game (a gliding tone with a breath of noise), not a recording.
- **Tune-Up's traffic camera and siren** (`games/tuneup/src/sound/notes.ts` `ticketVoc`):
  synthesized in code for the game (two clicks of noise, a rising whine and a soft two-tone
  siren), not a recording.
- **Public-domain melodies.** The games' and the site's music is arranged and synthesized for
  this project (there is no recording to credit), but a few pieces quote older tunes whose
  compositions are in the public domain in the US:
  - _Teddy's Little Bigger Adventure_: `games/teddy2/disk/main.cmf` (Main Street) quotes
    **Yankee Doodle**, a traditional American tune (18th century), public domain; arrangement
    by the game.
  - _I Screamed, She Smirked_: `games/smirked/disk/title.cmf`, `story.cmf` and `foyer.cmf`
    open with the mordent of the **Toccata and Fugue in D minor**, BWV 565, credited to
    J. S. Bach (about 1704), public domain; arrangement by the game.
  - _The desk's wall phone_: its hold music (`web/src/desk/room/phone/sounds.ts`) is the
    opening of **Für Elise** by Ludwig van Beethoven (about 1810, published 1867), public
    domain.
  - _Teddy's Little Biggest Adventure_: its ending song (`games/teddy3/src/sound/music.ts`)
    plays **Happy Birthday to You**, the tune of "Good Morning to All" by Mildred J. Hill
    (1893), public domain in the US; arrangement by the game, which credits it on its
    credits screen.
  - _Twinkle, Twinkle_: `games/twinkle/disk/twin.cmf` is the French nursery tune **Ah! vous dirai-je, maman** (1761), the tune of "Twinkle, Twinkle, Little Star", public domain; arrangement by the game.
  - The site also plays a synthesized music-box arrangement of **Yankee Doodle**, the same
    traditional tune, public domain.
  - _RSD's sample music on the CD_ quotes public-domain works: `GMMOONLT.CMF` is the first
    movement of Beethoven's Piano Sonata No. 14, the **Moonlight** (1801); `GMRANGE.CMF` is
    **Home on the Range** (Daniel E. Kelley, music, and Brewster M. Higley, words, 1872).
  - _The shareware games A-J's Quest (`cd/sharware/ajquest`) and Ralph's game
    (`cd/sharware/fluffyr`)_ use `GMFAIRY.CMF`, the **Dance of the Sugar Plum Fairy** from
    Tchaikovsky's _The Nutcracker_ (1892), public domain.
- **Third-party music under copyright.** Three shareware games on the CD by A-J Games,
  _Bounerim_ (`cd/sharware/bounerm`), Ralph's game (`cd/sharware/fluffyr`) and _Sign of the
  Hedgehog_ (`cd/sharware/signhdg`), include `SND7.CMF`, an arrangement of John Williams's
  **The Imperial March** (1980), which is under copyright and not licensed by this project.
  It is kept as those games were distributed in the 1990s, unaltered, as part of their
  authors' original files.
- **Pictures in the CD's games.** Most of the CD games' pictures are drawn or rendered, but
  some are scanned photographs, paintings or frames of film. None of them name a source, so
  these were traced in October 2026 by looking at them and searching by text; where a source
  is not certain it says "likely" or "appears to be". They are kept unaltered, as their
  authors distributed them, and are not licensed by this project:
  - _Nebula_ (`cd/gameware/nebula`, RSD): `BLUE.GIF` is the **Blue Marble**, the photograph
    of the Earth taken by the crew of Apollo 17 in 1972
    ([NASA](https://en.wikipedia.org/wiki/The_Blue_Marble) ([Archived Wikipedia article on The Blue Marble](https://web.archive.org/web/20261027005634/https://en.wikipedia.org/wiki/The_Blue_Marble))), also small in `MENU.GIF` and
    `NOVA.FLI`. `SATRING.GIF` is a **Voyager 1** picture of Saturn's crescent and rings
    (1980, frame C3501159, the same picture as `cd/picture/space/planets/c3501159.gif`),
    tinted blue. `YELOSUN.GIF`, `YELOLOW.GIF`, `YELOBYE.FLI`, `NOVA.FLI` and `MENU.GIF` appear
    to be a **Voyager 1** color picture of Jupiter's moon **Io** (1979) with a volcanic plume
    on its edge ([archived NASA/JPL Io photojournal](https://web.archive.org/web/20250710081417/https://photojournal.jpl.nasa.gov/target/Io)). These NASA pictures
    are in the **public domain** in the US. The green planet in `GREENHI.FLI`, `GREENBYE.FLI`
    and `HISCORE.GIF` is a planet photograph tinted green, likely also from NASA (possibly
    Mars); its source was not identified.
  - _Woman Warrior and the Outer Limits_ (`cd/gameware/outerlim`) and _Woman Warrior and the
    Attack From Below_ (`cd/gameware/warrior`), by Sheldon Chase for KD Software: their title
    pictures (`OLSTART.GIF`, `WARRIOR.GIF`, and the same collage in their `MENU.FLI`,
    `MENUBOX.FLI` and `TEXTBOX.FLI`) and the ending picture `OLENDING.GIF` are frames
    captured from the television series
    [**The Outer Limits**](<https://en.wikipedia.org/wiki/The_Outer_Limits_(1963_TV_series)>) ([Archived Wikipedia article on The Outer Limits (1963 series)](<https://web.archive.org/web/20261103071617/https://en.wikipedia.org/wiki/The_Outer_Limits_(1963_TV_series)>))
    (1963–1965). The game's own story screen says it "uses parts from two episodes",
    ["The Cry of Silence"](https://en.wikipedia.org/wiki/Cry_of_Silence) ([Archived Cry of Silence episode article](https://web.archive.org/web/20260319203621/https://en.wikipedia.org/wiki/Cry_of_Silence)) (1964), whose star
    June Havoc the woman appears to be, and
    ["The Zanti Misfits"](https://en.wikipedia.org/wiki/The_Zanti_Misfits) ([Archived The Zanti Misfits episode article](https://web.archive.org/web/20261006155152/https://en.wikipedia.org/wiki/The_Zanti_Misfits)) (1963). The series
    is **under copyright** (today MGM's), not licensed by this project.
  - _Paper Airplane_ (`cd/sharware/paperair`), by Matt Bell: its title picture `GMTITLE.GIF`
    is **The Nazgûl** by **Ted Nasmith** (gouache, first published in the 1990 Tolkien
    Calendar; [tednasmith.com](https://www.tednasmith.com/tolkien/the-nazgul/) ([Archived Ted Nasmith’s The Nazgûl](https://web.archive.org/web/20250817133910/http://www.tednasmith.com/tolkien/the-nazgul/))), scanned with the title
    lettered over it. `OPENPAP.GIF`, a falcon turning into an F-16, may be **Jody Sjogren**'s
    _Metamorphosis II: Falconfyre_ (1986;
    [Wright State University](https://wright.libraryhost.com/repositories/2/top_containers/6194) ([Archived Wright State University archive container](https://web.archive.org/web/20261201155558/https://wright.libraryhost.com/repositories/2/top_containers/6194))),
    which was not confirmed. The figure of cloud over a runway in `ENDPAP.GIF` is a painting or
    photo collage whose source was not identified. All are **under copyright**, not licensed by
    this project.
  - _Sample_ (`cd/gameware/sample`, RSD): `SAMPLE.GIF`, also in `MENUBKG.FLI` and
    `TEXTBKG.FLI`, is a **painting** of tropical birds (a long-billed orange bird, a
    blue-and-yellow macaw, a hummingbird and egrets) whose artist was not identified;
    presumably under copyright.
  - _Houses_ (`cd/gameware/houses`, RSD): `HOUSES.GIF` and `BKG.GIF` are a **photograph** of a
    boathouse with a canoe on a pond; its source was not identified.
  - _Glubada Pond_ (`cd/gameware/glub`): `OCEAN.GIF` (also in `END.FLI`) is the CD's own
    picture library's `cd/picture/nature/ocean1.gif`, a beach photograph; `POND.GIF` is its
    `cd/picture/nature/amer01_i.gif`, a mountain lake; and `WATER.GIF` is another photograph.
    Their sources were not identified.
  - _RSD's title picture_ (`GMTITLE.GIF`, "Recreational Software Designs' Game-Maker
    Presents:", in many of the CD's games) is lettered over a **photograph of clouds** whose
    source was not identified.
- **The CD's picture and animation libraries** (`cd/picture`, `cd/animate`) are a collection
  of 1990s GIF pictures and FLI animations of mixed and mostly unrecorded origin: NASA
  pictures (Voyager, Magellan, Viking, the Space Shuttle) alongside photographs of cars,
  places and animals whose photographers are not named and which are likely under copyright.
  They are kept as Andy Stone released them and are not on the website.
- **The sample and shareware games on the CD** (`cd/`) remain the work and copyright of
  their authors (RSD, A-J Games, KD Software, GameLynk, Sheldon Chase, Mark Hadley, Matt
  Bell and others). Shareware games are shown play-only, with their authors' original
  notices; they have no download, can't be edited, and the desk's make-believe GMCRACK
  leaves them alone. The CD's tools are kept as it held them, each its author's: LHarc 1.13
  (`cd/backup/lharc.exe`, "(c)Yoshi, 1988-89") and LHA 2.13 with its
  documentation (`cd/sharware/tools`, Haruyasu Yoshizaki), and Alchemy Mindworks' Graphic
  Workshop shareware for DOS and Windows (`cd/sharware/tools/gwsdos.zip`, `gwswin.zip`).
  None of them are on the website.

## The Bard of Bizarre recordings: personal, non-commercial only

The Bard of Bizarre's song and monologue recordings were made with Riffusion (one service,
later called Producer.ai and now Google Flow Music) during Lewis's **free plan**. Lewis pays
for the service now, and the animated covers (Mustard Seed Hustle's and Thread the Needle,
Brother Camel's) were made on the paid plan, but every recording was made on the free plan. The service's terms for free-plan output allow
"personal, non-commercial uses only". So the recordings, and every voice clip cut from them,
are **not covered by the MIT License**: don't sell them or use them commercially. The
recordings themselves aren't in this repository.

These files are cut from those recordings (each game's `tools/cutClips.py` cuts them):

- `games/<id>/src/sound/clips/*.wav` in goat, mustard, needle, loaf, remote, carl,
  reckoning, loofah, smirked, sweats and risi: the short clips cut from the recordings.
- The voice clips on each game's disk (`games/<id>/disk/*.voc`), and so in every download
  and on The Sofa BBS:
  - **Third Goat from the Left** (goat): HEY, HOOK, NIGHTLNG, SEESYOU, YAY.
  - **Mustard Seed Hustle** (mustard): ALIVE, FEET, HALLELU, HUSTLE, KEEPON, MOUNTAIN.
  - **Thread the Needle, Brother Camel** (needle): DREAM, GOLD, HUMPDOWN, SQUEEZE, THREAD.
  - **Loaf #13 (Left in the Basket)** (loaf): BREAD, COUNTME, MAMA, STILL, TWELVE, WASTED.
  - **Where's the Remote?!** (remote): DOGCAT, FRIDGE, HAND, MOM, RACCOON, REMOTE, SNEAKY.
  - **A Fly Named Carl** (carl): AUX, HOOK, LAMP, MISS, NAMED, SEEN, SMILE, TIME, WINDOW.
  - **The Great Dairy Reckoning of 3:17 A.M.** (reckoning): ALMOND, BEGONE, BETRAY, BETTER,
    CANT, COLON, COWARD, DEMON, ENEMY, INTOL, LACTAID, OHNO, SHINS, SUFFER, and FLUSHLAC and
    SLAMWRTH (a made sound followed by a clip).
  - **Cleanse Me, O Loofah, But Leave My Soul** (loofah): BRINE, LINE, LUCIFER, MANGO, NEVER,
    PINK, ROUGH, SCRUBBUS, WORSE, WRONG, and DRAINNEV and TOWEL (a made sound followed by a
    clip).
  - **I Screamed, She Smirked** (smirked): AFRAID, ASHAMED, CARDBRD, DONTRUN, EXIT, FOG,
    GETDOWN, JUICE, MILD, NOTREAL, OKAY, PATS, SNEEZING, SWORD, TARGET, WEREWOLF.
  - **Shakespeare in Sweatpants** (sweats): the 68 monologue clips, `<line>_L`, `_O`, `_P` and
    `_W` for each of ANTS, BIRD, BLNKT, CART, CHAIR, FICUS, GOAT, ITCH, KALE, LIKE, LILY, OUT,
    PEN, PIZZA, PLATE, SOCKS and UMBR.
  - **Veni, Vidi, Risi!** (risi): CANIS, CANTEMUS, CHEDDAR, CORONA, CURRIMUS, DII, FELIS,
    FLATUS, NEMO, PISCIS, QUIS, RIDETIS, SUMMA, TECTA, TER, TITUS, VICTORIA.

Each of those games' LICENSE.TXT names its clips under "VOICE CLIPS: NOT MIT", its readme and
credits say so, and the Windows, Mac, Linux, DOS and web-app downloads' notices repeat it, as
does the one-page download's text (`web/src/export/recordedAudio.ts`). **Everything else in each game is MIT licensed**: the
code, levels, art, text, the other sound effects (made in code) and the FM (CMF) music
arranged or composed by Claude. Certified Rat Tickler has no recording, so none of it is
affected.

## About this fork

Lewis bought Game-Maker in 1992 with money earned shoveling snow that winter
([Moten Snow-to-Software Operations](https://lewismoten.com/1992/12/11/moten-snow-to-software-operations-founder-operator/) ([Archived Moten Snow-to-Software Operations history](https://web.archive.org/web/20260126172455/https://lewismoten.com/1992/12/11/moten-snow-to-software-operations-founder-operator/))).
He made a few games with it, among them a Christmas game full of candy canes and Santa
Claus, but never sold or gave them out, and none survive: they were lost with much else in
an apartment fire during college. He never received a newsletter, never knew there were
BBSes trading Game-Maker games, and never heard there was a later version; he left for
college in 1994, and his parents may well have taken any mail for junk. The original
license and payment terms confused him and felt restrictive, which was the main reason he
never shared his games. He was a kid without a bank account who bought things with money
orders paid for out of his allowance. The Sandbox BBS, the Owner's Guide's plain wording
and the free, open license here are the version of Game-Maker he wishes he'd had.

## Third-party formats, trademarks and code

Game-Maker: Sandbox Edition contains no third-party code except as listed. It reimplements file
formats from their published descriptions and from Game-Maker's own source.

- **L-Space (the Library's gap between two stacks)**: a nod to Terry Pratchett's Discworld, where the librarian travels between libraries through the stacks. Only the idea of a shelf-gap that leads elsewhere is borrowed; no text or characters from the books. The Library's ambient cough, page turn and chair creak are synthesized in `web/src/library/ambience.ts`.
- **GIF**: "The Graphics Interchange Format© is the Copyright property of CompuServe
  Incorporated. GIF℠ is a Service Mark property of CompuServe Incorporated." GIF images
  are encoded and decoded with LZW compression, which was patented by Unisys; those
  patents expired in 2003–2004.
- **FLI** animations: the Autodesk Animator format of Autodesk, Inc., implemented from its
  public documentation.
- **ZIP**: the ZIP reader and writer in `web/packages/archives/src/project/zip.ts` follow
  PKWARE's _.ZIP File Format Specification_ (`code/GM/APPNOTE.TXT`). PKWARE disclaims
  any warranty that the information is current or accurate. Anyone using it assumes the
  risk of damage from inaccuracies, and the information may change without notice.
- **Sound Blaster**, **CMF** (Creative Music File), **VOC** and **SBI**: trademarks and
  formats of Creative Technology Ltd. The CMF player is a port of Game-Maker's own
  `SBMUSIC.C` and of the behavior of Creative's SBFMDRV driver; no Creative code is used.
- **YouTube**: the Library lists Lewis Moten's own videos about this project, from his
  YouTube channel. Their card pictures are copies of YouTube's thumbnails kept on the site, so
  showing the Library asks YouTube for nothing; a video's player is embedded from
  youtube-nocookie.com only when the visitor presses Play.
- **The Game Crafter's Large Retail Box template** (thegamecrafter.com,
  `templates/large-retail-box.png`): the Library's retail boxes to print follow its
  measurements (a 13.25 × 15.75 in sheet at 300 dpi, a 9.375 × 11.875 in face, 1.125 in walls,
  0.6875 in turn-ins, 1/2 in glue tabs, a 1/8 in bleed and safe line;
  `web/src/manual/printables/retailBoxTemplate.ts`). None of its art is copied; the box art and
  die lines are drawn by this project. The disk and CD label sizes are the common sticker-paper
  sizes (a 2.75 in wrap-around 3.5" diskette label; a 117 mm CD label with a 41 mm hole).
- **OPL2 / YM3812** FM synthesis: a chip by Yamaha Corporation. The emulation in
  `web/packages/engine/src/audio/opl.ts` was written for this project.
- **PNG** (RFC 2083): the Assistant's pictures for AI tools (`web/packages/tools/src/image/png.ts`) are
  written from the specification; compression is the browser's or Node's own.
- **Model Context Protocol** and **WebMCP**: the local server for AI tools (`web/scripts/mcp`)
  speaks the Model Context Protocol with its MIT-licensed TypeScript SDK (see Tools used to
  build and test). The editor's Assistant can also offer its tools through WebMCP, a draft of
  the W3C Web Machine Learning Community Group, implemented from the draft with no code used.
- **The Assistant chat** (`web/src/assistant/chat`) talks to the person's own AI with plain
  `fetch`: OpenAI's Chat Completions API shape (which OpenAI, LM Studio and Ollama's `/v1`
  take) and Ollama's `/api/chat`, both written from their public API documentation with no
  code used. No model ships with the site; each person sets up their own (Ollama or an
  OpenAI-compatible server). A game changed with it keeps an "Assistant: <model> via
  <provider>" line in its companion data, and its Windows, Mac, Linux and web downloads show
  that line in their About text. The chat was written by **Claude Opus 5.5** as Lewis
  directed.
- **The music editor and its FM instruments** were made for this project. The editor is an
  original design, not based on AdLib's Visual Composer, and no AdLib or Creative instrument
  bank is included. The classic piano and brass, and one kick drum used in two games, matched
  AdLib's `STANDARD.BNK` settings (PIANO1, BRASS1, BDRUM1). They were replaced with original
  patches in October 2026. Some of the original RSD songs in `cd/` and `runtime/` use
  AdLib's BRASS1 settings; they are kept as RSD released them.
- **8×8 text font**: Daniel Hepper's `font8x8_basic`, plus accented letters and symbols
  from his `font8x8_ext_latin` and `font8x8_misc` and Greek letters from his `font8x8_greek`
  (`web/packages/engine/src/gfx/cp437Glyphs.ts`), all in the public domain. The
  [upstream font8x8 headers](https://github.com/dhepper/font8x8/blob/master/font8x8_basic.h) ([Archived font8x8 basic glyph header](https://web.archive.org/web/20261006213845/https://github.com/dhepper/font8x8/blob/master/font8x8_basic.h))
  also credit Marcel Sondaar and International Business Machines (public domain VGA fonts)
  as their basis. The other code page 437 glyphs (card suits, notes, arrows, math signs)
  were drawn for this project using Claude Opus 5.5 under Lewis Moten's direction and are
  distributed under this project's MIT License.
- **3×5 micro font** (`games/teddy/src/art/draw.ts`, extracted into
  `web/packages/tools/src/microFont.ts`): the small sign font introduced by Lewis Moten
  using Anthropic Claude Opus 5.5 in
  [commit 7241036f49cab9dea52f58541e30ce6c9ce86052](https://github.com/lewismoten/GameMaker-SandboxEdition/commit/7241036f49cab9dea52f58541e30ce6c9ce86052) ([Archived 3×5 micro font commit](https://web.archive.org/web/20261122125458/https://github.com/lewismoten/GameMaker-SandboxEdition/commit/7241036f49cab9dea52f58541e30ce6c9ce86052)).
  It is distributed under this project's MIT License. OpenAI Codex (GPT-6/6.1) extracted
  its bitmap table and added the toolkit's reusable rendering APIs. This font has its own
  project provenance, separate from Daniel Hepper's public-domain 8×8 fonts.
- **Caveat** (the handwriting in the Owner's Guide's registration record,
  `web/src/manual/regRecord.ts`), a font by Impallari Type ("Copyright 2014 The Caveat
  Project Authors"), under the SIL Open Font License 1.1. Its 600 weight, cut to Latin-1
  with fontTools (its name and license kept inside it), is kept with the site as
  `web/src/manual/fonts/caveat-600.woff2`, with the license beside it (`Caveat-OFL.txt`), so
  the page asks no font server for it. It isn't in exported games. It is also the pencil hand of Dex Dynamo's
  science report in In The Year 2000!'s box (`web/src/manual/printables/dexReport.css`), loaded from the same file.
  The report's text and pencil drawings, and the board photos in it (renders of the kit's 3D viewer data), were made
  by Claude Sonnet 5.5 (Anthropic) for this project.
- **ChatGPT**, **Riffusion** (later **Producer.ai**, now Google's **Google Flow Music**:
  one service under its successive names) and **DeepAI** are their owners' names for the
  tools used to make the Bard of Bizarre songs and art, and **ChatGPT** and **Gemini** for
  the tools Lewis reviews and brainstorms with (see Credits); none of their code is used.
- **ChatGPT** (OpenAI) also wrote the YouTube description, chapters and title of the livestream
  the Library shows ("RDS Game-Maker Sandbox Edition - Live"), from the video's transcript that Lewis gave it.
- **MS-DOS** is a trademark of Microsoft Corporation; **IBM PC** of IBM; **DOSBox** is a
  separate GPL program and is not included. `npm run dosbox` (`web/scripts/dosbox.ts`) only lays
  out a folder of this repository's files for a DOSBox the developer installs, and opens it.
- **Modem sounds** on the desk (`web/src/retro/bbs/modem.ts`, `lineSpeed.ts`): the dial tone,
  touch-tones (the standard DTMF pairs), rings and each line speed's handshake are
  synthesized in code from the published standards: **Bell 103** (300 baud) and **Bell 212A**
  (1200), the Bell System's, and the ITU-T's **V.22bis** (2400), **V.32** and **V.32bis**
  (4800 to 14,400), **V.8** and **V.34** (28,800 and 33,600) and **V.90** (56K). No recording of
  a modem is used. The names are their owners'; nothing else of theirs is used.
- **TTYs (text telephones)** on the desk (`web/src/retro/bbs/baudot.ts`, `tdd.ts`,
  `ttyInfo.ts`): the 5-bit Baudot code at 45.45 baud, its 1400/1800 Hz tones and its US
  figures table follow ITU-T Recommendation V.18 (1994) and ANSI/TIA-825. The code table was
  cross-checked against Asterisk's `main/tdd.c` (GPL v2, Digium); none of its code is used.
  The period facts are from Gallaudet University's Technology Access Program (TTY Basics,
  V.18 notes), the FCC (relay service nationwide from July 26, 1993), and Ultratec.
  **Ultratec** and **Turbo Code** are Ultratec, Inc.'s names; Turbo Code (U.S. Patent
  5,432,837) is named only as the historical protocol, and nothing of it is implemented.
  Mrs. Novak and her number (555-0156) are made up.
- **Real names in the games.** The games name some real hardware, software and products of
  their time as part of the setting: AdLib, VGA, the RCA 1802, MOS 6502 and Atari 400, Yamaha's
  OPL3, AMI BIOS, PKZIP and PKUNZIP, Xmodem, Ymodem and ZMODEM, Renegade BBS and The Major BBS (Galacticomm's; The Sofa runs a look-alike), VPIC (Bob Montgomery's picture viewer; the desk's is a look-alike), QEMM, the 286 to Pentium, Windows 3.1 and NT, OS/2, the ATI, Trident, Tseng and
  Paradise Super VGA cards (from RSD's own system requirements), the Remington Noiseless
  typewriter, Autodesk Animator and the CitiCar, an electric car Sebring-Vanguard built in the 1970s (Lewis's own car, THE CHEZ). The 1994 desk, where nearly everything does something when clicked and some things are hidden to find, was inspired by The Brothers Chaps' (Mike and Matt Chapman's) Homestar Runner and Strong Bad's emails, Flash cartoons whose last scenes hid extras to click; nothing of theirs is copied, and the names are their owners'. The TURBO BUTTON magazine's history of Easter eggs names the Atari 2600 and its games Adventure (Warren Robinett, 1980) and Moonlander (1973), and Atari's Steve Wright, who named Easter eggs. Brand names also appear where Lewis's
  song lyrics and his 100 Word Stories (in _KEEP IT BRIEF!_) are quoted word for word. These
  are trademarks of their respective owners; no endorsement is implied. Every other store,
  arcade, brand, product and publication in the games is made up.
- **Illogitech**, the brand on the desk's speakers and in their _TURBO BUTTON_ ad, is a made-up
  parody name. It is not a real company or product, and no connection with or endorsement by
  any company is implied.
- **Sound Boaster** and its maker **Overcreative Labs**, the sound card brand on the desk speakers'
  switch and in its _TURBO BUTTON_ ad, are made-up parody names. They are not a real company or
  product, and no connection with or endorsement by any company is implied. The desk PC's card
  is "Sound Blaster compatible", as the clone cards of the time said; Sound Blaster is Creative
  Technology's trademark (below). The makers' names printed on its chips in _Virus Blaster_
  (**YO MAMA!** on the FM music chip, **ANALOG DEVIOUS** on the DSP, **TEXAS INSTRUMENTALS** on
  the amplifier) are made-up parody names too, not real companies.
- **Gravitas** and its **GRAVITAS PC GamePad**, the game pad on the desk's keyboard tray and in
  its _TURBO BUTTON_ ad, are a made-up parody name. It is not a real company or product, and no
  connection with or endorsement by any company is implied. The ad's prices ($24.95 for the pad,
  $33.95 for the joystick) are part of the story, after what Lewis remembers paying in 1994.
- **HOLE-Y MOLEY**, the Disk Doubler, and its maker **Punchline Products**, the disk notcher in its
  _TURBO BUTTON_ ad, are made-up parody names. They are not a real company or product, and no
  connection with or endorsement by any company is implied; the ad's drawing of the press is this
  project's own. Its price ($14.95) is part of the story, after what Lewis remembers paying.
- **Borland C++** was included in the original 2014 repository (in `tools/`) to build the
  DOS source; it is Borland's (now Embarcadero's) software and is not covered by the MIT
  License, so this fork leaves it out. The README says where to get it.
- **The git history** still holds them: the early commits contain Borland C++ (`tools/BORLANDC`)
  and the Borland and Creative library files listed below, which later commits removed. Those
  files in the history are their owners' and aren't covered by the MIT License.
- **Borland's runtime library** files that Game-Maker's source was built with (`CL.LIB`,
  `EMU.LIB`, `MATHL.LIB`, the startup code `STARTUP.ASM`, `SETARGV.ASM`, `SETENVP.ASM`,
  `FULLPATH.C`, `RULES.ASI`, and the `EGAVGA.BGI` graphics driver) and **Creative's Sound
  Blaster library** `SBCL.LIB` were in `code/` in the original repository. They belong to
  Borland and Creative Technology, not the MIT License, so this fork leaves them out (also
  from `code/GM/GM.ZIP`). The web port uses none of them: its sound and graphics are
  written from the formats and from how the DOS programs behaved.
- **`SNDBLAST.DRV`**, the Sound Blaster voice driver in `cd/gm` and `runtime/run/GM`, is
  Creative Technology's software ("Copyright (c) Creative Technology Pte Ltd., 1989-1990.
  All rights reserved") and is not covered by the MIT License. It is included as it came
  on the original Game-Maker CD, and "Export for DOS" adds it to exported games the way
  Game-Maker's own Transfer utility did. It will be removed if Creative asks.
- **`XFERPLAY.EXE`** and Game-Maker's other DOS programs (`cd/gm`, `runtime/run/GM`) were
  built by RSD with Borland C++ and Creative's library, so they hold Borland's run-time
  code ("Borland C++ - Copyright 1991 Borland Intl.") and Creative's FM music functions
  ("Copyright (c) Creative Technology Pte Ltd, 1990"), as every program built with them did.
  "Export for DOS" ships `XFERPLAY.EXE` (renamed after the game) and `SNDBLAST.DRV` with
  a README that gives Game-Maker's MIT License and names these parts.
- The desk's hardware brands (ILLOGITECH, SOUND BOASTER and Overcreative Labs, GRAVITAS, PIXELMAX, SQUEAK, AwkWard BIOS, Square Deal Pad Co.'s mouse pads), the magazine's other advertisers (HOLE-Y MOLEY and Punchline Products, Kiln & Kilobyte's mugs, Tin Can Telecom's modem, Shoebox Media Co.'s disk box), and its phone
  numbers are made up, as are the magazines and awards on the game boxes and the magazine
  _TURBO BUTTON_, its prices and its coupons. Its two BBSes
  are named after real Pittsburgh boards, The Sofa and the Sandbox (Lewis's own); how they
  look, what's on them and their numbers are made up.
- **TURBO BUTTON's Game-Maker ad** (its send-away ad, `web/src/manual/magazine/sections/ads.ts`)
  takes its look from the full-page Game-Maker ad by RSD and KD Software in _Computer Gaming
  World_ #99 (October 1992), page 55
  ([Internet Archive](https://archive.org/details/Computer_Gaming_World_Issue_99/page/n53/mode/2up)):
  a hot pink page, big condensed serif headlines, a grid of screenshots and an order coupon.
  Its words, pictures and coupon are new; nothing of the original ad is reproduced, and the
  page links to the original.
- **The level check** (`web/src/editor/check`): its heat map's six colors are taken from
  **viridis**, the color map by Stéfan van der Walt and Nathaniel Smith (CC0, public domain
  dedication), chosen because it reads with every kind of color vision; its monster and
  text-screen contrast is the **relative luminance and contrast ratio** of the W3C's Web Content
  Accessibility Guidelines (WCAG) 2, and its flashing check follows WCAG 2's **three flashes a
  second** threshold (success criterion 2.3.1). The tools package’s `kit/flashMeter` also follows the relative
  luminance and flashing thresholds. All are used as published; no code of theirs is
  included.
- **Color-vision simulation matrices** (`web/packages/engine/src/gfx/colorVision.ts`, the one copy; used by
  the palette editor's Color vision check in `web/src/editor/editors/palette/colorVision.ts`, by the badge
  look-alike check in `web/scripts/badgeSimilarMetrics.ts` (`npm run badges:similar`), and by the Starter
  `games/colors/` in `build.ts`, `tools/colorCheck.ts` and `tools/shots.ts`, and by `games/color-doors/` in `src/views.ts`, to draw its five palettes): protanopia, deuteranopia and
  tritanopia are simulated with the severity-1.0 matrices published by **Gustavo M. Machado, Manuel M.
  Oliveira and Leandro A. F. Fernandes**, "A Physiologically-based Model for Simulation of Color Vision
  Deficiency" (IEEE Transactions on Visualization and Computer Graphics 15(6), 2009), applied in linear
  RGB as the paper describes. The palette editor's grayscale is the WCAG 2 relative luminance above (`games/color-doors/`'s no-color view keeps each color's Rec. 709 luminance) and
  the badge check's is Rec. 601 luma; the editor and `games/colors/` measure how alike two colors look with
  the CIE's **CIELAB** color space and 1976 color difference (ΔE), using the sRGB standard's (IEC 61966-2-1)
  transfer curve. All are published formulas and numbers; no code of theirs is included. The simulation
  only draws pictures and runs checks; no game ships the matrices. The shared module was written by Claude
  Sonnet 5.5, an AI model made by Anthropic, under Lewis Moten's direction.
- **The sound effect makers** (`web/src/audio/sfxSynth.ts`, `sfxPresets.ts` and
  `web/src/editor/tools/speakerFx.ts`) follow the idea of **sfxr**, Tomas Pettersson's
  ("DrPetter") 2007 sound effect generator: a few sliders for pitch, slide, vibrato and an
  envelope, with presets (jump, coin, hurt, explosion…) that give a new take each time. The
  synthesizers were written fresh for this project; no sfxr code is included.
- **The sound set editor's "Preview as PC speaker"** (`web/src/audio/vocToSpeaker.ts`) finds
  each step's pitch with the normalized square difference function and its "first peak near the
  highest" rule from **Philip McLeod and Geoff Wyvill**, "A Smarter Way to Find Pitch"
  (Proceedings of the International Computer Music Conference, 2005), with parabolic
  interpolation of the peaks, and falls back on the zero-crossing rate for noise. Written fresh
  from the paper; no code of theirs is included.
- **The music editor's accompaniment generator** (`web/src/editor/editors/music/arrange/`)
  finds a tune's key with the **Krumhansl-Schmuckler** method, using the major and minor key
  profiles published by **Carol L. Krumhansl and Edward J. Kessler** (Psychological Review 89,
  1982), and picks its chords with a Viterbi pass; its takes are seeded with **Mulberry32**, the
  public-domain generator by Tommy Ettinger. Its band's patterns follow the project's own
  `web/packages/tools/src/kit/song.ts`. The profile numbers are published data; no one else's code is included.
- **Seeded random numbers and string hashes** (`web/src/seededRandom.ts`, shared by the
  walkthroughs, printables, magazine art, felt eggs and editors) use three public-domain
  algorithms: **Mulberry32** by Tommy Ettinger, **xorshift32** from George Marsaglia's
  "Xorshift RNGs" (Journal of Statistical Software 8, 2003) and the **FNV-1a** hash by Glenn
  Fowler, Landon Curt Noll and Kiem-Phong Vo. Each is a few lines written from its description.
- **Mr. Yuck** is a trademark of UPMC Children's Hospital of Pittsburgh. The green
  poison-warning sticker on the desk's phone is a simple drawing in tribute to it, not the
  original artwork.

## The Mac, Windows and Linux players

Download → Mac, Windows and Linux wrap a game's one web page in a small player program
written for this project (`mac/`, `win/`, `linux/`; the prebuilt players are in
`web/public/mac`, `web/public/win` and `web/public/linux`). Every such download carries the
notices below that apply to it as `THIRD-PARTY-NOTICES.txt` (and the Windows `.exe` inside
itself, under its window menu's "Third-party notices…"); the text is in
`web/src/export/notices.ts`. What the players contain or use from others:

- **Windows: the WebView2 interface header.** `win/Player/webview2.h` lists the vtable slots
  and interface IDs the player calls, generated from `WebView2.h` of Microsoft's WebView2 SDK
  (NuGet `Microsoft.Web.WebView2` 1.0.3485.44), which is under a BSD-style license:
  "Copyright (C) Microsoft Corporation. All rights reserved." The license's full text is
  kept at the top of that file. No other SDK file is included, nor Microsoft's
  `WebView2Loader.dll`.
- **Windows: finding the WebView2 runtime.** The player loads the runtime's own
  `EmbeddedBrowserWebView.dll` from the folder Edge's updater records in the registry, the
  approach of the open source [webview](https://github.com/webview/webview) ([Archived webview repository](https://web.archive.org/web/20261029084245/https://github.com/webview/webview)) library (MIT
  License, Copyright (c) 2017 Serge Zaitsev, Copyright (c) 2022 Steffen André Langnes). The
  approach is credited in `win/Player/main.c`; the player's code is written in C for this
  project.
- **Windows: the Microsoft Edge WebView2 Runtime** is Microsoft's software, part of Windows
  10 and 11; it is not included. Microsoft Edge and WebView2 are trademarks of Microsoft.
- **Windows: the C runtime startup code.** The `.exe` players are built by `win/build.sh`
  with [Zig](https://ziglang.org/) ([Archived Zig project](https://web.archive.org/web/20261118192057/https://ziglang.org/)) (MIT License), whose MinGW-w64 libraries link a little of
  the MinGW-w64 runtime's startup code into each program; the program otherwise calls only
  Windows' own DLLs. In the runtime's words, such a program "was built using MinGW-w64 and
  statically linked against the MinGW-w64 runtime. Some parts of the runtime are under
  licenses which require that the copyright and license notices are included when
  distributing the code in binary form." Those permissive notices (the mingw-w64 project's
  own, copyright 2009–2013, and its contributors') are listed in
  [COPYING.MinGW-w64-runtime.txt](https://github.com/mingw-w64/mingw-w64/blob/master/COPYING.MinGW-w64-runtime/COPYING.MinGW-w64-runtime.txt) ([Archived MinGW-w64 runtime license](https://web.archive.org/web/20261122125502/https://github.com/mingw-w64/mingw-w64/blob/master/COPYING.MinGW-w64-runtime/COPYING.MinGW-w64-runtime.txt)).
- **Linux: GTK 3 and WebKitGTK** (`libwebkit2gtk-4.1` or `-4.0`, with GLib and GTK; GNU
  LGPL 2.1 or later) are loaded with `dlopen` when the player starts, from the computer's own
  packages. None of their code or headers is included: the few functions the player uses are
  declared by hand in `linux/Player/main.c`. The program is built by `linux/build.sh` with
  Zig against glibc 2.28, so it carries only glibc's small start files (GNU LGPL 2.1 or
  later, with the exception that lets them be linked into any program).
- **Mac: AppKit and WebKit**, Apple's frameworks that are part of macOS. The player
  (`mac/Player/main.swift`) links only to the system's own libraries.
- Zig itself is a build tool; beyond the runtime pieces above, the Windows and Linux
  players may contain a few of its compiler support routines (compiler_rt, MIT License,
  Copyright (c) Zig contributors). The `.dmg`, `.tar.gz` and `.zip` containers, the Mac code signature and the Windows
  resources are written by this project's own code in `web/src/export/`, with the generic
  ISO 9660 / Rock Ridge writer in `web/packages/tools/src/iso9660.ts` and the Windows
  resource writer in `web/packages/tools/src/kit/peResources.ts` (format references and
  implementation credits in that package's `NOTICE.md`).

## Third-party code and acknowledgments in the original source

The original source in `code/` is the Stones' work, but it also holds other people's code
and documents, kept as Andy Stone published them. Each keeps its own terms, not the MIT
License, and its notices stay in the files. Most of it is reference material that
Game-Maker's makefiles don't build.

**Documents and citations**

- **CRC-32**: PKWARE's ZIP format description `code/GM/APPNOTE.TXT` (described in
  `code/Image/PNG/INDEX` as from PKZIP 1.93a) says "The CRC-32 algorithm was generously
  contributed by David Schwaderer and can be found in his excellent book 'C Programmers
  Guide to NetBIOS' published by Howard W. Sams & Co. Inc." The same file credits Roger
  Schlafly for PKZIP's encryption and Robert Mahoney for the `.ZIP` name, and cites
  Storer, _Data Compression, Methods and Theory_ (Computer Science Press, 1988) and Held,
  _Data Compression, Techniques and Applications_ (John Wiley & Sons, 1987). Game-Maker's
  own C and assembly code computes no CRC.
- **FLI format**: `code/Image/FLI/FLIDOC.TXT`, the _Turbo C FLI Library_ document for
  Autodesk Animator files, "Copyright 1989-1990 Dancing Flame, San Francisco. Program Code
  and Library by Jim Kent. Documentation by Jim Kent and Heidi Brumbaugh." Andy Stone's
  `FLI.CPP` quotes it in a comment.
- **PNG specification**, tenth draft (`code/Image/PNG/PNG10.TXT`, `PNG.TXT`): copyright
  1995 Thomas Boutell, which may be reproduced only "in complete and unaltered form".
- **References in comments**: `code/GM/SVGAA.ASM` marks a commented-out ATI bank switch
  "From svgakt30.zip", and `code/DRV/STLTH64.ASM` cites "vgadoc3" for an S3 register.
- Also kept as found: the Association of Shareware Professionals' ombudsman statement
  (`code/GM/OMBUDSMN.ASP`); a captured SunOS 5.4 `make` manual page
  (`code/Image/PNG/MAKEINFO.TXT`); and the installer's credit line for Haruyasu
  Yoshizaki's LHarc (`code/GM/FLOPINST.CPP`), the archiver it ran (`LHARC.EXE` itself
  is on the CD, in `cd/backup`; see above).

**Bundled code by other authors** (all under `code/Image/`)

- **Info-ZIP Zip 2.0.1 and UnZip 5.12** (`PNG/ZIP`, `PNG/UNZIP`, `PNG/ZIP201.ZIP`,
  `PNG/UNZIP512.ZIP`). Zip: "Copyright (C) 1990-1993 Mark Adler, Richard B. Wales,
  Jean-loup Gailly, Kai Uwe Rommel, Igor Mandrichenko and John Bush. Permission is granted
  to any individual or institution to use, copy, or redistribute this software so long as
  all of the original files are included, that it is not sold for profit, and that this
  copyright notice is retained." UnZip's terms are in `PNG/UNZIP/COPYING`. They include
  Samuel H. Smith's 1989 copyright on the code in `UNREDUCE.C` and the old unshrink, which
  says "Do not use any of this in a commercial product"; Igor Mandrichenko's VMS code (not
  for profit); and Greg Roelofs's `UNSHRINK.C`, which requires his name to stay with it.
  Mark Adler put `inflate`, `explode`, `funzip` and `ship` 1.7 (`PNG/SHIP17.ZIP`) in the
  public domain or left them uncopyrighted. `PNG/ZIP/MKTIME.C` is copyright 1988, 1989
  David MacKenzie. Info-ZIP's comments also thank Haruhiko Okumura (`ar`/`ar002`).
  `PNG/UNZIP/CONTRIBS` lists the other contributors.
- **pnglib 0.6** (`PNG/T`, `PNG/PNGLIB06.ZIP`, 1 May 1995), the draft PNG reference
  library: "Copyright (c) 1995 Guy Eric Schalnat, Group 42, Inc." It may be used, copied,
  modified and distributed provided its origin isn't misrepresented, altered versions are
  marked, and the notice in `png.h` stays. The zlib library it needs isn't included.
- **GIFSAVE** 1.0 (`GIF`), by Sverre H. Huseby (1992): "dedicated to the Public Domain".
  It isn't part of Game-Maker's build.
- **BMP2BGI** 1.0 (`BMP2BGI1.ZIP`, 1991) by Richard G. Rasulis, Jr. ("(c) R.G.Rasulis
  Consulting Services"). Its `BMP.H` is "(c) Ziff-Davis Publishing", from Charles
  Petzold's article in _PC Magazine_ (vol. 10, no. 10, pp. 365–370). No license is
  given.

**Unattributed, so flagged rather than credited**

- `code/GM/SBC.H`, `SBCVOICE.H`, `SBCMUSIC.H`, `SBCTS.H` and `SBMIDI.H` declare the
  functions of Creative's Sound Blaster library (`SBCL.LIB`, left out, above). They
  carry no notice but appear to come from Creative's developer kit.
- `code/Image/LZTIMER.H` declares `ZTimerOn`/`ZTimerOff`/`ZGetTime`, the names used by
  Michael Abrash's "Zen timer". The timer itself isn't included, and its use in
  `IMAGE1.CPP` is commented out.
- `code/DRV/S3_BIOS.ASM` (not built) looks like code taken from a disassembled S3 video
  BIOS.
- `code/GM/APTE.TXT` appears to be a Borland technical note.
- The sample pictures in `code/Image/PNG/PICS` are of unknown origin. One of them says so
  itself ("Peppers").

**What the web port uses**: none of this code. `web/packages/archives/src/project/zip.ts` writes its own
table-driven CRC-32 (the standard ZIP polynomial that APPNOTE credits to Schwaderer) and
follows APPNOTE's layout. The FLI reader `web/packages/engine/src/formats/fli.ts` follows Andy Stone's
`FLI.CPP` and the format in Kent's `FLIDOC.TXT`. The GIF LZW coder in
`web/packages/engine/src/formats/gif.ts` is new, not GIFSAVE. `web/packages/engine/src/formats/voc.ts` follows
Creative Labs' voice file format (Creative's own driver decoded it in DOS); the engine's sound
playback and slow-PC timing (`web/packages/engine/src/audio/engine.ts`,
`web/packages/engine/src/engine/slowPc.ts`) follow Peter Savage's `SOUNDC.C`; and `web/src/vga/sndedit.ts` ports `SNDEDIT.C`.

## DOS reference tables and the scroll overflow: chiguire

Pull request 4 to gandrewstone/GameMaker (https://github.com/gandrewstone/GameMaker/pull/4 ([Archived Game-Maker pull request 4](https://web.archive.org/web/20261122125508/https://github.com/gandrewstone/GameMaker/pull/4)),
by chiguire, MIT License like the upstream repository) ran the original PLAYGAME in DOS with a
frame-dump hook and kept the results. This fork uses two things from it:

- The tables in `games/kit/dosStates/` (one line per 20 ticks of a DOS replay of eight games'
  `demo.rec`: tick, score, scene, character position), copied unchanged from
  `port/baseline/<game>/states.txt`. `games/kit/dosStates.ts` compares our engine against them.
- The finding that ChangeScroll's speed arithmetic overflows a 16-bit `int` in DOS. Our
  `web/packages/engine/src/engine/scroll.ts` wraps the same way.

## The Pocket Player

The firmware's source and its own credits moved to its own repository, https://github.com/lewismoten/gamemaker-pocket ([Archived GameMaker Pocket Player repository](https://web.archive.org/web/20261122125509/https://github.com/lewismoten/gamemaker-pocket)) (see its NOTICE.md). What follows stays here because GameMaker still serves the prebuilt firmware images and the install page (`web/public/pocket/`) and makes the data the board plays.

OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented the category and six-thumbnail library browser, optional version-1 package/index metadata, source-name overlays, title search scope, disposable card metadata cache, stable project identities, preview packing, host renders and regression checks. The previews reuse existing game artwork and this project's title/level renderers; their original credits remain.

OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, revised the Pocket Player's card discovery, picker search and labels (including incremental search and paging redraws, the search icon and the calibration explanation), display options and setup flow, touch packet handling, single-touch jump wedges, saved sticky direction, packers, full-panel scene and text-page clearing, bounded picture bands and regression checks. Existing game assets retain their own credits.

A firmware for the ESP32-3248S035 board that plays the Starter games, and an install page (`web/public/pocket/`). Claude Sonnet 5.5 wrote the firmware and the page. The firmware binaries' complete third-party notices are in [`web/public/pocket/fw/NOTICES.txt`](web/public/pocket/fw/NOTICES.txt).

- **LovyanGFX 1.1.16** (lovyan03, FreeBSD/BSD-style license, with its bundled Adafruit_ILI9341, Adafruit_GFX and TFT_eSPI notices), the **Arduino core for ESP32 2.0.16** (LGPL-2.1), **ESP-IDF v4.4.7** (Apache-2.0), and **Mbed TLS 2.28.7** (Apache-2.0 chosen from its Apache-2.0-or-GPL-2.0-or-later offer) are compiled into the firmware image set. Their versions, source and license URLs, copyright lines, and required complete license texts are in the firmware notices file. The Pocket Player's picture tuning (gamemaker-pocket `src/picturetune.h`) resends LovyanGFX's ST7789 and ILI9341 init values and offers alternate panel voltage and gamma-table values after TFT_eSPI's ST7789 init (Bodmer, FreeBSD license, whose notice is in the same file) and common ST7789 and ILI9341 module examples.
- Both boards’ firmware includes **joltwallet/esp_littlefs 1.14.1** (Brian Pugh, MIT) and its filesystem core, **littlefs-project/littlefs 2.9.0** (the littlefs authors and Arm Limited, BSD-3-Clause). The [firmware notices](web/public/pocket/fw/NOTICES.txt) include both upstream revisions and complete license texts.
- The firmware is built with **PlatformIO** and its `espressif32` platform; they are build tools, not code asserted to be redistributed in the served firmware binaries.
- **ESP Web Tools** 10.2.1 (esphome/esp-web-tools, Apache-2.0, Open Home Foundation) is copied, as built, into `web/public/pocket/ewt/` with its license. It bundles **esptool-js** 0.5.7 (Espressif, Apache-2.0: its LICENSE and npm package say so; an earlier line here said MIT, which was wrong), **@material/web** (Google, Apache-2.0), **improv-wifi-serial-sdk** (Improv Wi-Fi maintainers, Apache-2.0), **Lit** (Google, BSD-3-Clause), **pako** (MIT, with zlib-license parts), **atob-lite** 2.0.0 (MIT; its license names no copyright holder) and **tslib** (0BSD); `web/public/pocket/ewt/THIRD-PARTY.txt` carries the notices. The bundled flash stub programs use GPL-2.0-or-later. Their main flasher code credits Cesanta Software Limited and Espressif Systems. The ESP32-C5 payload matches [legacy flasher stub v1.5.1](https://github.com/espressif/esptool-legacy-flasher-stub/tree/v1.5.1) ([Archived Espressif legacy flasher stub v1.5.1](https://web.archive.org/web/20261122130216/https://github.com/espressif/esptool-legacy-flasher-stub/tree/v1.5.1)), and the other ten match [v1.3.0](https://github.com/espressif/esptool-legacy-flasher-stub/tree/v1.3.0) ([Archived Espressif legacy flasher stub v1.3.0](https://web.archive.org/web/20261122130222/https://github.com/espressif/esptool-legacy-flasher-stub/tree/v1.3.0)). The installer carries the license in `LICENSE-flasher-stubs.txt`. Nothing loads from outside the site. The install page (`web/public/pocket/index.html`, `install.js`, the two board drawings in `img/`) is Claude Sonnet 5.5's work; it asks "Which board?" and has a manifest for each board.
- OpenAI Codex (GPT-6.2 Astra), directed by Lewis Moten, traced the installer’s bundled flash programs to their source releases and updated the installer notices and site credits in November 2026.
- The board's pin numbers come from community tables: https://homeding.github.io/boards/esp32/panel-3248S035.htm ([Archived HomeDing ESP32-3248S035 board reference](https://web.archive.org/web/20260810022528/https://homeding.github.io/boards/esp32/panel-3248S035.htm)) and https://community.home-assistant.io/t/help-making-esp32-3248s035-work/748332 ([Archived Home Assistant ESP32-3248S035 discussion](https://web.archive.org/web/20260617005335/https://community.home-assistant.io/t/help-making-esp32-3248s035-work/748332)). Only numbers are used.
- The speaker pin (GPIO 26, the ESP32's DAC2, wired to the board's JST1.25 2-pin speaker connector) comes from rzeldent's platformio-espressif32-sunton board definition `esp32-3248S035C.json` (`SPEAK=26`; https://github.com/rzeldent/platformio-espressif32-sunton ([Archived PlatformIO Sunton board definitions](https://web.archive.org/web/20260224215506/https://github.com/rzeldent/platformio-espressif32-sunton)), MIT License). Only the pin number is used; none of its code. The tune timing (36 steps of 1/145.6 s) follows `code/GM/PLAYGAME.C` and the web engine. Claude Sonnet 5.5 wrote `speaker.h` and `pcspeaker.h`.
- The files `pocketData.ts` writes into `pocket-out/data/` (copied into gamemaker-pocket's `data/`) are the Starter games' own maps, blocks, palettes and hero files, deflated and shared between games. The firmware unpacks them with an ESP32 ROM raw-deflate decoder; the Mac test uses the system zlib and ships nothing. Its separate primary provenance remains to be pinned before it is credited as a firmware component.
- **miniz / tinfl** (Rich Geldreich, public domain, with its later MIT-style option): the firmware calls `tinfl_decompress` through ESP-IDF's `rom/miniz.h`. The decoder is code already burned into the ESP32 chip's ROM, so no miniz source is compiled into or shipped in the firmware image set; the header is part of ESP-IDF (Apache-2.0, above). Named here because the firmware depends on it.

## Tools used to build and test

OpenAI Codex (GPT-6), directed by Lewis Moten, refreshed the January 2027 development dependencies and their generated credits.

- **Tesseract OCR** (Tesseract contributors, Apache-2.0) reads camera screenshots in `scripts/look.mjs`.
- **pySerial** (Chris Liechti, BSD-3-Clause) connects to the Pocket Player for setup and SD card writing.
- **cwebp** (WebP project authors, BSD-3-Clause) is the libwebp encoder used for editor and old-web screenshots.
- **esbuild** (Evan Wallace, MIT License, Copyright (c) 2020 Evan Wallace) bundles and transforms JavaScript for builds and local checks.

OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added capture-matrix validation and failure regressions to the PLAYGAME measurement collector and plotter (`tools/dosbox-286/`).

Built with [TypeScript](https://www.typescriptlang.org/) ([Archived TypeScript project](https://web.archive.org/web/20261118025054/https://www.typescriptlang.org/)) (Apache-2.0),
[Vite](https://vite.dev/) ([Archived Vite project](https://web.archive.org/web/20261201082029/https://vite.dev/)), [Vitest](https://vitest.dev/) ([Archived Vitest project](https://web.archive.org/web/20261121053836/https://vitest.dev/)) and vite-node (MIT, both from the
Vitest project), and
`@types/node` (MIT), and checked with [Prettier](https://prettier.io/) ([Archived Prettier project](https://web.archive.org/web/20261117201724/https://prettier.io/)) and
[ESLint](https://eslint.org/) ([Archived ESLint project](https://web.archive.org/web/20261118040147/https://eslint.org/)) with `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`
and `globals` (MIT). The local MCP server for AI tools (`web/scripts/mcp`, `npm run mcp`) uses
the [Model Context Protocol TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) ([Archived Model Context Protocol TypeScript SDK](https://web.archive.org/web/20261111040111/https://github.com/modelcontextprotocol/typescript-sdk))
(`@modelcontextprotocol/sdk`, MIT, Anthropic, PBC) and [ws](https://github.com/websockets/ws) ([Archived ws WebSocket library](https://web.archive.org/web/20260928043401/https://github.com/websockets/ws))
(MIT, Einar Otto Stangvik, Arnout Kazemier, Luigi Pinca and contributors) with `@types/ws`
(MIT, DefinitelyTyped); they run only on the developer's own computer, in Node. These are the
third-party development dependencies in the workspace manifests, used to build, test and run local tools; none of
their code ships in the app except Vite's small module runtime and preload helper (MIT, Copyright (c) 2019-present, VoidZero Inc. and Vite contributors; the downloads' notices carry that line). The site's Credits page (`#/credits`) lists every one of them and the packages
they use, with versions and licenses, from root `package-lock.json`. The native players are built with Zig (MIT) and, on a Mac, Apple's Swift compiler;
see above for what ends up in them.

The desk's black-light poster (`games/kit/scans/blacklight.py`) is drawn on the developer's
computer with Pillow (MIT-CMU License) and NumPy (BSD); the Caveat font was cut down with
fontTools (MIT). Only their output is committed.

The player machine-code diff (`scripts/player-diff/`, research only) runs on the developer's
computer with [Capstone](https://www.capstone-engine.org/) ([Archived Capstone disassembler](https://web.archive.org/web/20261117075234/https://www.capstone-engine.org/)) 5.0.7 (BSD-3-Clause, Nguyen Anh
Quynh and contributors) to disassemble, and [Deark](https://entropymine.com/deark/) ([Archived Deark extraction tool](https://web.archive.org/web/20261116182725/https://entropymine.com/deark/)) (MIT,
Jason Summers) to unpack PKLITE/EXEPACK copies. The scripts and original player analyses
were written by **Claude Opus 5.5** (Anthropic), directed by Lewis Moten. Only their small
text reports are committed; historical corpus binaries and full disassembly are not.
Public-safe integration, source-label exports and optional-dependency tests were contributed
with **Hermes / OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten.

The tour's narration script (`web/scripts/narrate.ts`, `npm run voice`) runs on the
developer's computer with ffmpeg, Pocket TTS's ONNX model and ONNX Runtime's WASM build (see
"The guided tour's voice" in Credits), read from folders outside the repository; only the clips
it makes are committed. Its check (`web/scripts/narrate/verify.ts`, `npm run voice:check`)
hears each clip with OpenAI's Whisper (MIT; the large-v3 model, run by whisper.cpp, MIT, or
openai-whisper's own command), on the developer's computer, to find words the voices said
wrong; nothing of it ships. `npm run voice:words` (`web/scripts/narrate/words.ts`) checks the
pronunciation lexicon the same way and also with facebook's **wav2vec2-base-960h** (Apache-2.0,
a quantized ONNX copy kept outside the repository), which spells out the sounds it hears; it
runs only on the developer's computer and nothing of it ships.

`npm run video:transcript` (`web/scripts/videoTranscribe.ts`) runs on the developer's computer
with yt-dlp (Unlicense), ffmpeg, and whisper.cpp (MIT) with OpenAI's Whisper large-v3 model
(MIT), on the maintainer's own YouTube videos. Only the transcripts it writes are committed;
the Library marks each one made this way as made with Whisper speech recognition.

The Bard of Bizarre games' song tools (`games/kit/song/*.py` and each game's
`tools/analyze.py` and `tools/cutClips.py`) run on the developer's computer with ffmpeg,
NumPy and SciPy (BSD), and OpenAI's Whisper (MIT) for word timings when it is installed.
They read recordings that are not in the repository, and nothing of theirs is
committed except the note data and clips they produce. Browser checks during development
(playwright-core, Apache-2.0, and axe-core, MPL-2.0, which `npm run tour:check` uses) are
development dependencies of `web/` and ship in nothing.

### Previewable source audio conversion

Recorded authoring clips are stored as lossless mono 8-bit PCM WAV files, with RIFF/WAVE
PCM fields documented by [Microsoft](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-waveformatex) ([Archived Microsoft WAVEFORMATEX reference](https://web.archive.org/web/20261117144611/https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-waveformatex)). Native WAV conversion uses this project’s own reader. The tools package's Node-only `audio-files` entry invokes an external FFmpeg
executable to decode compressed sources such as FLAC and Ogg, or resample audio to native VOCs; no FFmpeg code
or executable is bundled. FFmpeg is by the FFmpeg developers under LGPL-2.1-or-later, or
GPL-2.0-or-later when GPL components are enabled ([license](https://ffmpeg.org/legal.html) ([Archived FFmpeg license information](https://web.archive.org/web/20261109102526/https://www.ffmpeg.org/legal.html))).
The converter, source-format migration and verification were implemented with OpenAI
Codex under Lewis Moten's direction. Existing audio, voices, source recordings and their
credits are unchanged; the native DOS audio bytes are preserved.

Claude Opus 5.5 independently found the WAV format tag and chunk order defects and the missing
TypeScript coverage of the tools package's tests.
OpenAI Codex (GPT-6.2 Astra) fixed WAV format tag and chunk order handling in the tools package,
added its regression tests and wired the package's tests into TypeScript verification.

The source-only game build runner, reproducibility and historical-version checks, and
parallel Depth Perception animation rendering were implemented with OpenAI Codex under
Lewis Moten's direction. No third-party rendering code or data was added.

### Consolidated game-building helpers and fonts

Reusable builders, drawing and image processing, synthesis, native animation and checking
helpers are owned by `web/packages/tools`. The extended rounded and square 3×5 glyphs
were consolidated from the public games' existing font tables. They and the rounded
stroke-lettering data were made for this project by Lewis Moten using Anthropic Claude
Opus 5.5, under the project's MIT License. Their provenance, source commits and references
for median-cut quantization and sphere tracing are recorded in
[the tools package's notices](web/packages/tools/NOTICE.md). CP437's separately credited
public-domain data and this project's additions keep their existing attribution.
OpenAI Codex consolidated the helpers and consumers, preserved the existing game output,
and implemented the shared rendering adapters and verification under Lewis Moten's direction.

### Depth Perception's plastic trinkets

The 3D-printable STL files in Depth Perception's box (Roll Ray, Count Polygon, THE CHEZ, the teapot,
Doc Leo with the rubber chicken, Teddy and Gwinn) are meshed by code from the game's own
distance-field models, with no hand-made meshes: surface nets, the binary STL writer and the
mesh checks are in `web/packages/tools/src/mesh`, and the small WebGL viewer in the desk's box is
original code, with no 3D library. They were written with Anthropic Claude Sonnet 5.5 under Lewis
Moten's direction, under the project's MIT License. The teapot is a nod to the Utah teapot
(Martin Newell, University of Utah, 1975); it is drawn from ellipsoids, a torus and a cone, and
none of Newell's patch data is used. OpenAI Codex fixed color-body clipping and unused palette
handling and wrote the mesh regression tests.

The multi-color 3MF files follow the 3MF Core Specification (3MF Consortium, https://3mf.io ([Archived 3MF Consortium site](https://web.archive.org/web/20261119022037/https://3mf.io/)), published under
its open license): a ZIP package with `3D/3dmodel.model`, `[Content_Types].xml` and `_rels/.rels`, one
object per color with a base material color. The ZIP container is written by this project's own small
writer (`web/packages/tools/src/mesh/zipFile.ts`); no 3MF or ZIP library is used.

The other games' pixel-figure trinkets (`games/kit/pixelTrinkets.ts`) are made from each game's own
hero and monster pictures and palette, one pixel to one block, with no outside art; the code was
written with Anthropic Claude Sonnet 5.5 under Lewis Moten's direction.

The laser-cut wooden nickels (`games/kit/laserNickels.ts`, with `laserNickelDefs.ts`, and the SVG builder, pixel
text and preview in `web/packages/tools/src/kit/laser*.ts`) are made for Lewis Moten's Glowforge from each game's own
hero and monster pictures, drawn as pixel engraving, with the words from each game's own text. Their letters are the
engine's 8×8 PC font (Daniel Hepper's public-domain `font8x8_basic`, credited above) and the project's 3×5 micro
font; no outline font and no other outside art is used. The code was written by Claude Sonnet 5.5 (Anthropic) under
Lewis Moten's direction.

Final Curtain's laser-cut Stage Box (`games/sleuth/laser/`, with the joint and layout helpers `laserJoints.ts` and
`laserLayout.ts` beside the nickel builder) was designed and coded by Claude Sonnet 5.5 (Anthropic) from Lewis Moten's
idea of an etched proscenium box with two curtains and a prop dagger. The mechanism (a stack of plates gated by pegs,
with a comb on the drawer) is original; finger joints and sliding slots are common woodworking. Its engraving uses only
words already in Final Curtain, set in the same public-domain 8×8 PC font as the nickels. OpenAI Codex added and tested
validation of joint dimensions and cell counts, and the engraving containment check for round parts.

The meshes are thinned (`web/packages/tools/src/mesh/decimate.ts`) by quadric edge collapse, the
method of Michael Garland and Paul Heckbert's "Surface Simplification Using Quadric Error Metrics"
(SIGGRAPH 1997), written from the paper with no code from any library; the published method is an
algorithm, not licensed code. It was written with Anthropic Claude Sonnet 5.5 under Lewis Moten's
direction.

### New paper and laser kits, fold viewer and art courses

Snowbound's Plowed Street puzzle box (`games/snowbound/laser/`), In The Year 2000!'s
Teleport-A-Phone cryptex (`games/year2000/laser/`) and Tune-Up's paper THE CHEZ
(`games/tuneup/laser/`) were designed and coded with **Claude Sonnet 5.5** (Anthropic),
directed by Lewis Moten, under this project's MIT License. Their cut shapes, engraving,
print artwork and assembly sheets are drawn in code, using the project's existing laser
helpers and credited pixel fonts. Existing game artwork and words retain their credits.

The cryptex's larger cavities, hidden code-drawn pictures, library-stock packing, fabrication
checks and build notes were revised with **OpenAI Codex (GPT-6)**, directed by Lewis Moten.
No new third-party artwork, code or fonts were added.

Wrong Number's die fold model and animated SVG viewer
(`web/src/manual/printables/balloonCubeFold.ts`, `balloonCubeFoldView.ts`) were written
with **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten, using the project's
existing paper net and face art. The earlier intermediate folding diagram retains its
OpenAI Codex credit below.

The seven art courses (`web/src/artCourses/`) and their figure generators
(`web/scripts/artCourseFigures*.ts`, `artCourseKit.ts`) were written and drawn with
**Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten, under this project's MIT
License. Their figures use original code-drawn blocks and this project's existing game
art; those games' credits remain.

### Tiny Shelf Classification

The Library's call numbers (such as 614-MAH) use the **Tiny Shelf Classification**, dedicated to
the public domain (CC0 1.0) by Lewis Moten, github.com/lewismoten/Tiny-Pockets-Press. Only the
few codes the Library uses are copied, in `web/src/library/tinyShelf.ts`. The cabinet and
shelves styling and markup were written by Claude Sonnet 5.5 under Lewis Moten's direction.

### Tiny Pockets Press logo

The small logo on the brass plaque at the top of the Library's card catalog is the Tiny Pockets
Press logo (`logo-256.png`, github.com/lewismoten/Tiny-Pockets-Press), © 2026 Lewis Moten,
under the ISC License ("Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above copyright notice and this
permission notice appear in all copies."). It ships as `web/public/library/tiny-pockets-press.webp`
(a lossless conversion). The photocopier beside the cabinet and the plaque were drawn in CSS by
Claude Sonnet 5.5 under Lewis Moten's direction.

### Sandscript, the Sandbox games' secret alphabet

Sandscript (`games/kit/sandscript.ts`), the alphabet for little messages hidden in the Sandbox
games, and its key on the folded note in the Library room (`web/src/library/sandNote.ts`) were
designed for this project by Claude Opus 5.5 under Lewis Moten's direction, under the project's
MIT License. Its letters were drawn fresh (strokes and dots hanging from a rim on a 3 × 3 grid);
they are not copied from any existing alphabet, cipher or game's script.

### The repository's social preview

The desk scene in `docs/social-preview-*.png` (the README's top image and GitHub's link
preview) was painted by **ChatGPT** (OpenAI) from Lewis Moten's prompt and a pack of the site's
own renders: the desk's props, the Game-Maker box, TURBO BUTTON's cover and the room. Claude
Opus 5.5 laid the real DOS Game-Maker Map Maker screen into its monitor, drew the tablet on its
stand (showing a screenshot of the site's home page) in CSS, and lettered the title and the
sticky note, under Lewis Moten's direction.

### Ready-made palette references

The tools package's `palettePresetData.ts` contains Atari NTSC/PAL swatches by Ricardo
Cancho Niemietz (2008, public-domain dedication with unrestricted-use fallback), NES
swatches from Persune's Pally (MIT-0, copyright 2024 Persune), and Groepaz's Commodore 64
NTSC CXA2025 reference swatches (unrestricted free use, attribution appreciated).
OpenAI Codex extracted and adapted the swatches to this project's VGA palette conventions
under Lewis Moten's direction. Source links, transformations and Pally's complete license
are in [the tools package's notices](web/packages/tools/NOTICE.md#ready-made-palette-reference-data).
No third-party font or image file was added.

RGBI and SMS hardware mappings use project-owned MIT code referring to IBM's 1984
_Technical Reference: Options and Adapters_ and Maxim / SMS Power's palette documentation,
linked in the tools notices. The monochrome ramps, added skin/hair ramps and four LCD-green
shades are project designs made by Lewis Moten using OpenAI Codex, under the project's MIT License.
Exported player-page and native-download notices carry the reference palette credits.

### The Phone of the Future (electronics kit)

`games/year2000/phone/` holds a solderable toy-phone design: a KiCad 9 schematic and two-layer
board, a PIC16F628A firmware in assembly, a bill of materials and a mechanical interface file.
It was designed by Claude Sonnet 5.5 (Anthropic) under Lewis Moten's direction, using KiCad
(kicad-cli for ERC, DRC and exports) and gputils/gpasm. The circuit, footprints, generators and
a small PIC16F84A-style simulator are project-owned MIT code. The schematic embeds symbols copied from
the KiCad stock libraries (CC-BY-SA 4.0 with the KiCad libraries exception, KiCad Libraries
Development Team). References: the ITU-T Q.23 DTMF frequencies, the MT8870D (Mitel/Zarlink/
Microchip), CM8870 (California Micro Devices), HT9170 (Holtek), MAX7219 (Maxim Integrated), GNQ-3641 (G-NOR), PIC16F628A and MCP1702 (Microchip) datasheets. The README's programming steps use ZEPPP (Zero External Parts PIC Programmer by battlecoder, MIT License, https://github.com/battlecoder/zeppp ([Archived Zeppp PIC programmer repository](https://web.archive.org/web/20251101025126/https://github.com/battlecoder/zeppp))); none of its code is copied. The 3D models are simple boxes and cylinders written by project code. The design is untested hardware.

The two builds of the kit (the 99 x 99 mm Junior Lab Edition and the 73.66 x 175.26 mm Deluxe Model) carry silkscreen QR codes
made with **OpenCV**'s `QRCodeEncoder` (Apache-2.0, the OpenCV team; `games/year2000/phone/tools/silkart.py`) and checked by its
QR detector, and block art of Dex Dynamo taken from the game's own sprite (`games/year2000/src/sprites/sprites.ts`).
The 3D-printed shell, dial, button caps and battery box (`tools/shell.ts`, `shellParts.ts`) are signed-distance shapes meshed
by this repository's trinket tools, designed by Claude Sonnet 5.5 (Anthropic) under Lewis Moten's direction. The AAA cells'
maker "ZORP" is invented. The shell is untested: nothing has been printed.

Claude Opus 5.5 (Anthropic) adjusted the Junior Lab back tray's ribs to clear the battery holder and regenerated the printable tray and its 3D viewer model.

The dial draws on dAcid's [Rotary Dial mechanism](https://www.thingiverse.com/thing:3153349) ([Archived Rotary Dial mechanism page](https://web.archive.org/web/20251121182448/https://www.thingiverse.com/thing:3153349)) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); [Archived CC BY 4.0 license](https://web.archive.org/web/20261130222514/https://creativecommons.org/licenses/by/4.0/)) for its one-piece spring and frame, clip-on finger stop, center screw through flat-printed parts, and digits beneath the finger holes. The phone kit uses its own geometry and spring parameters. OpenAI Codex documented this credit and added its regression test.

- **Embroidery generator and Maximus's patch** (`web/packages/tools/src/embroidery/`, `games/maximus/patch/`, `web/src/desk/boxes/patchModel.ts`): the stitch generator, the DST, EXP and PES writers, the single-line lettering, the stitch simulation and the patch design were written by **Claude Sonnet 5.5** (Anthropic), directed by Lewis Moten. The file layouts follow the public descriptions of the Tajima DST, Melco EXP and Brother PES/PEC formats kept by the open embroidery projects (Embroidermodder's libembroidery, MIT, and pyembroidery, MIT); no code or data was copied, and the PES thread-chart indices are approximate. The patch uses only the game's own colors and words. Nothing has been sewn on a real machine.

## Native SDL host prototype

- **OpenAI Codex**, directed by Lewis Moten, implemented the SDL launcher, file/input/display/timing adapters, PCM VOC first cut, replay checks and documentation in `hardware/pi-player/`. It compiles the existing Pocket C++ core and font directly; their existing credits remain. The VOC implementation follows this project's own decoder and the original RSD file-format behavior. No original DOS source is modified.
- OpenAI Codex (GPT-6.2 Astra) fixed the Pi player’s per-game effect lookup and tested extraction for directory libraries and bundles. Codex also fixed short launcher key taps and tested them through the SDL event queue.
- **SDL2**, by Sam Lantinga and contributors, is linked as an external library under the **zlib license** ([upstream license](https://www.libsdl.org/license.php) ([Archived SDL license](https://web.archive.org/web/20261003234122/https://www.libsdl.org/license.php))); no SDL source is copied. The host was built against Homebrew SDL2 2.32.70.
- **zlib**, by Jean-loup Gailly and Mark Adler, is linked externally for raw-deflate asset loading under the **zlib license** ([upstream license](https://zlib.net/zlib_license.html) ([Archived zlib license](https://web.archive.org/web/20261118022621/https://zlib.net/zlib_license.html))). Neither library is relicensed by this project; retain their license notices when distributing binaries and dependencies.
- **ymfm**, by Aaron Giles and contributors, **BSD-3-Clause** ([upstream](https://github.com/aaronsgiles/ymfm) ([Archived ymfm repository](https://web.archive.org/web/20260818045944/https://github.com/aaronsgiles/ymfm))), is the planned OPL2 backend documented in `hardware/pi-player/MUSIC.md`. No ymfm code or binary is included or linked yet.
- **Player Patching Manual** (`web/src/programmersGuide/patching1994.md`, `web/src/manual/printables/patchingManual.ts`, `patchingPlates.ts`): original words, byte-layout figures, booklet integration and verification written with **OpenAI Codex (GPT-6)**, directed by Lewis Moten. References are this project's Programmer's Guide, player patch tables, Sandbox game metadata and the original RSD source and CD executables; the existing RSD MIT credit remains. No text from the printed RSD manual was copied.

- **Livestream game follow-up (November 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented Colors That Work’s playable palette lesson, removed unused Beat the Clock monster templates, drew the paper cube’s intermediate folding diagram, revised the Stage Box assembly and lock diagrams, and added the phone BOM’s numeric cost export and regressions. Existing game art, music, source data, and color-vision algorithm credits remain.

- **Desk machine settings** (`web/src/desk/pc/machine*.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented the hardware dialog, remembered CPU and disk timing, accessibility checks and regression tests using the existing engine estimates. No new third-party assets or game content were added. OpenAI Codex restored the default BIOS processor label and tested the startup text.
- **Livestream Desk, Editor, Site and Library follow-up**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented navigation, asset filtering, scene-panel layout, creation labels, download discoverability, cached-search scheduling, and regression checks. Existing game data and artwork retain their credits.

- **Full-window player snapshots**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented the camera control, DOS crop metadata, PNG regressions and documentation using this project’s existing PNG encoder. Original game artwork retains its existing credits.
- **CYD friendliness check** (`web/scripts/cyd*.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented the recorded-route measurements, engine probes, scoring, tests, and documentation. No game content or third-party material was added.
- **Try Again plank landing** (`games/one-more-try/`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, widened the upper plank and added headless jump checks against the original PLAYGAME collision rules. Existing Starter art and music retain their credits.

- **Game-Maker history source notes** (`docs/history.md`): OpenAI Codex (GPT-6.1 Sol), directed
  by Lewis Moten, researched and wrote the dated summaries. The cited interviews by EJR
  Tairne and accounts by Stacy Davidson and Cyborg Jeff remain their authors' work;
  the history links to the originals and Wayback snapshots and paraphrases them without
  reproducing their articles or artwork.
  The Usenet account paraphrases two November 1992 posts in rec.games.programmer archived on
  Discmaster (NN_1992_27): Andy Stone’s reply to Stacy Purcell (post 4743) and Kirk Baum’s
  follow-up (post 4778).

- **SEO housekeeping (November 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, revised metadata and public download generators and added discoverability regression checks. No new third-party code or artwork was added.

- **Portable animation Level check:** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, extracted the animation findings and tests into the tools package using the existing engine decoders.
- **Web editor tour review (November 10, 2026)** (`docs/editor.md`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, checked the tour against the editor source and revised its descriptions of controls and flows. Existing screenshots and their artwork retain their credits.
- **Level generator ceiling landings** (`web/packages/tools/src/kit/levelGen/platformReach.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, matched the reach model's ceiling collision snaps to PLAYGAME and added engine comparison regressions. OpenAI Codex added the regression for jumps that time out at the target coordinates. The original RSD code remains the behavioral reference.

- **Memory harness completion** (`web/scripts/perfMemory.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added explicit failure diagnostics, cleanup handling and browser-free regression tests.

- **Pocket packs: menu picture, credits and Top Ten background (November 10, 2026)** (`web/src/export/pocketPack.ts`): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, packed PLAYGAME scene 0 slots 2, 7 and 8 into SD-card Pocket packs, with tests.

- **Landscape dialog layouts (November 10, 2026)** (web/src editor, desk and settings dialog CSS): OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added short-landscape layouts so dialogs fit a phone held sideways; checked in a browser by Claude (Sonnet 5.5).

- **In The Year 2000! CitiCar boarding checks and hints** (`games/year2000/`): the DOS counter gate, missing-item signs and regression checks were made with **OpenAI Codex (GPT-6)**, directed by Lewis Moten.

- **Library stock for laser kits (November 11, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, adapted this project’s Proofgrade sheet helpers for the Plowed Street box, Stage Box and paper THE CHEZ, implemented hole nesting, fitting tables and regression checks, and wrote the build notes. Existing kit designs and artwork retain their credits; no new third-party material was added.
- **Kit 3D views and build notes (November 9 to 12, 2026)** (`web/src/desk/boxes/kitAssemblyViewer.ts`, `web/src/manual/printables/orbitCamera.ts`, `svgViewer.ts`, `balloonCubeFoldView.ts`, `feelieItems.ts`): **Claude** (Sonnet 5.5 and Opus 5.5, Anthropic), directed by Lewis Moten, wrote the sub-assembly views, orbit, zoom and reset camera, scrubber, die fold drag direction, in-page SVG viewer with fit and pan, and build notes. The camera and projection math is original code with no 3D library; no new third-party material was added.
- **Offline copy as one archive (November 12, 2026)** (`web/src/offline/archiveStore.ts`, `offlineCopy.ts`, `web/scripts/offlineArchive.ts`): **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, prepared the atomic single-archive offline copy and its tests, using the browser's own storage and compression streams. No third-party code was added.
- **Shared tiled-sign builder and Starter adoption (November 14, 2026)** (`web/packages/tools/src/kit/tiledSigns.ts`): **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten,
  implemented the game-wide tile builder, per-map vocabulary selection, separate shared borders, centered post, tests and
  documentation, and adopted the signs in First Steps; Lightning; Flicker and Flow;
  Twinkle, Twinkle; Beat the Clock; Big Bug; Smash It; Beams and Fog; Who Do You Want to Be?; Coins and Score, Color Doors, Colors That Work, Countdown, Cutscenes, Day and Night, Around the Room, Block Brains, Three Phases, Drop Down, Fireworks Night, Birds of a Feather, Follow Me, _Health and Hearts_, Home Keys, Pick It Up and Boots and Jet Pack, modeled on Stick Man Stars' signs by
  Lewis Moten / Claude Sonnet 5.5. Claude reviewed the rendered signs for Around the Room, Block Brains, Coins and Score, Color Doors and Colors That Work.
  **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, added the compact 4×8 font adapted from the micro font,
  automatic width-limited wrapping, tests, and compact boards in _Gravity On, Gravity Off_, _Heat Waves_, _Gusts_, Flash Safe, The Giant, Everybody Talks, Kit Ducks and Diagonal Wrap. It also adopted tiled signs in _Keys and Doors_, Kit’s Moves, Leaves in the Wind, Lights Out, One Key, Many Weapons, Meet the Monsters, Slide and Drift, Try Again, Parallax, Pictures and Cartoons, Score Popups, Stronger Keys, Power Up, Wired Room, Quicksand, Rain on the Path, Ride Along, Room to Room, The Same House, Say Something, The Show, Scroll or Stay, Don’t Get Seen, Looks Like a Wall and Little Shadows. **Hermes Agent running OpenAI Codex GPT-6.1 Sol** adopted them in Show the Count; Slippery and Bouncy; Spend It; Under the Surface; Teach, Test, Twist; Make a Title; Out Loud; Sound Board; Sounds and Music; Say the Word; 150 Blocks; Roll the Dice; and Lightning Bugs. **Hermes Agent running OpenAI Codex GPT-6.1 Sol**, directed by Lewis Moten, also applied the approved micro-plaque mapping to Power Up, Wired Room, Quicksand and Rain on the Path, preserving gameplay and refreshing recordings and view metadata where needed.
  The letters reuse this project's existing MIT-licensed micro font; no third-party assets were added.

- **Editor scene roles (November 14, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added timed-cutscene detection, native-game regression checks and scene role labels in Overview and file lists. Existing game data and export formats remain unchanged.

- **Starter held-rise rollout (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, applied the approved First Steps held-rise controls and bot timing to Both Together, Beams and Fog, Beat the Clock, Round and Round, Block Brains, 150 Blocks, Big Bug, and Three Phases, and refreshed their recorded walkthroughs. Existing artwork, music, and engine credits remain.

- **Starter held-rise rollout, batch C (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, applied the approved First Steps held-rise controls and bot timing to Roll the Dice, Flicker and Flow, Birds of a Feather, Follow Me, Graduation: First Steps, Graduation: Blocks and Showcase, The Sandbox Diploma, and Graduation: Heroes and Foes, and refreshed their recorded walkthroughs. Existing artwork, music, and engine credits remain.

- **Starter held-rise rollout, batch G (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, applied the approved First Steps held-rise controls and bot timing to The Show, Scroll or Stay, Don’t Get Seen, Looks Like a Wall, Little Shadows, Here Today, Show the Count, and Slippery and Bouncy, and refreshed their recorded walkthroughs. Existing artwork, music, and engine credits remain.
- **Starter raised-start camera pass, batch C (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added raised entrances and fixed vertical views to Roll the Dice, Flicker and Flow, Birds of a Feather, Follow Me, Graduation: First Steps, Graduation: Blocks and Showcase, The Sandbox Diploma, and Graduation: Heroes and Foes, and refreshed their walkthroughs. Existing artwork, music, and engine credits remain.

- **Starter held-rise rollout, batch I (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, applied the approved First Steps held-rise controls and bot timing to Make a Title; Twinkle, Twinkle; Under the Hood; Out Loud; Warning First; and Say the Word, and refreshed their recorded walkthroughs. Existing artwork, music, and engine credits remain.
- **Starter raised-start camera pass, batch E (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added raised entrances and fixed vertical views to Kit's Shop, Lightning, Lightning Bugs, Lights Out, Rooms on One Map, Parallax, and Pictures and Cartoons, reviewed Leaves in the Wind's existing banks and fixed views, and refreshed walkthroughs and view metadata. Existing artwork, music, and engine credits remain.

- **Starter raised-start camera pass, batch F (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, reviewed Score Popups, Stronger Keys, Wired Room, Quicksand, Rain on the Path, Room to Room, The Same House, and Say Something; added raised entrances and fixed vertical views where the lessons fit; preserved scrolling for climbing routes and the decorated house interiors; and refreshed recorded walkthroughs. Existing artwork, music, and engine credits remain.

- **Starter entrances (November 21, 2026)**: OpenAI Codex adjusted the entrance platforms and camera framing in Who Do You Want to Be?, Kit Ducks, Kit's Moves, Many Weapons, and Slide and Drift.

- **Starter scroll pass, batch D (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, reviewed the routes and adapted raised entrances and fixed vertical views in Graduation: Story and Finish; Graduation: Wiring and Worlds; Gravity On, Gravity Off; Gusts; Health and Hearts; and Heat Waves, and reviewed the climbing routes in Keys and Doors. Existing artwork, music, and engine credits remain.

- **Starter raised-start camera pass, batch G (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, revised the entrances and vertical framing in The Show, Scroll or Stay, Looks Like a Wall, Here Today, and Slippery and Bouncy, refreshed the affected title demos, and reviewed Don’t Get Seen’s trenches, the perspective courtyards of Little Shadows, and the climbing routes of Show the Count. Existing artwork, music, and engine credits remain.
- **Starter raised-start camera pass, batch I (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added raised turf entrances and fixed vertical views where the lessons fit in Make a Title; Twinkle, Twinkle; Under the Hood; Out Loud; Warning First; and Say the Word, kept scrolling for the high word ledge and bridge recovery pits, and refreshed recordings and view metadata. Existing artwork, music, voices and engine credits remain.

- **Starter raised-start camera pass, batch H (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added raised entrances and fixed vertical views to Slow Computers, Sound Board, Sounds and Music, Special Counters, Spend It, Switches, and Things That Grow, and refreshed their recorded walkthroughs. Three Tokens retains scrolling for its tall token ledges. Existing artwork, music, and engine credits remain.

- **Even-pixel tiled signs and two-line micro boards (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, fixed large-font scaling and minimum-width packing, added the two-line 3×5 option with whole-board word wrapping, one outer frame and refined micro letterforms modeled on Lewis’s hand-lettered sign, and applied it to Meet the Monsters. The glyphs reuse the project’s MIT micro font by Lewis Moten using Anthropic Claude Opus 5.5; no third-party font was added. **OpenAI Codex (GPT-6.1 Sol)** also made the adaptive four-pixel capital N and five-pixel W/M forms, eight kit arrows, one-pixel micro frames, reusable floating/posted/stacked plaque helpers, tests and comparison renders. Starter micro-sign plaques, batches A to M, were applied in batches by OpenAI Codex (GPT-6.1 Sol) on the Mac and by Hermes Agent running OpenAI Codex GPT-6.1 Sol on Kaylee (K1 and K2), all directed by Lewis Moten. Each batch applied the approved micro-plaque mapping and preserved gameplay blocks and geometry. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied Lewis’s approved micro-plaque mapping to First Steps, Meet the Monsters, Beat the Clock, Countdown, Smash It and Cutscenes, preserving their gameplay blocks. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied the approved mapping to Gravity On, Gravity Off, Gusts, Health and Hearts, Heat Waves, Home Keys, To the Horizon, Pick It Up, Boots and Jet Pack, and Keys and Doors, preserving gameplay geometry and shared plaque pixels. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied the approved micro-plaque mapping to Slow Computers, Snow Trails, Sound Board, Sounds and Music, Not That Key, Spend It, Under the Surface and Switches, preserving gameplay geometry and audio. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied the approved micro-plaque mapping to Ride Along, Road Tiles, Room to Room, The Same House and Say Something, preserving gameplay geometry, story screens, pictures and audio. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied the approved micro-plaque mapping to Walking Very Far, Out Loud, Dig It, Warning First, Watch Your Step, Who Wins?, Say the Word, Your First Game and Make a Title, preserving gameplay geometry, sounds, music and the POWER charts. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied the approved micro-plaque mapping to Slide and Drift, Near and Far, Try Again, Overhead, Parallax, Pictures and Cartoons, Score Popups and Stronger Keys, preserving gameplay geometry, parallax bands and picture and cartoon assets. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied the approved micro plaques to Both Together, Around the Room, Beams and Fog, Round and Round, Block Brains, 150 Blocks, Big Bug and Three Phases. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, also applied the approved mapping to Who Do You Want to Be?, Coins and Score, Color Doors, Colors That Work, Corner View, Day and Night, Diagonal Wrap and Everybody Talks. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, also applied the approved micro plaques to Drop Down, Kit Ducks, Fireworks Night, Flash Safe, Flicker and Flow, Birds of a Feather, Follow Me and The Giant, and corrected lesson approaches and short grounded posts in batch C. **Hermes Agent running OpenAI Codex GPT-6.1 Sol** (K1 and K2 on Kaylee), directed by Lewis Moten, applied the approved micro-plaque mapping to Kit’s Moves, Kit’s Shop, Leaves in the Wind, Lightning, Lightning Bugs, Lights Out, Rooms on One Map and One Key, Many Weapons. No new third-party material was added.
- **Specials held-rise rollout, batch 1 (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, applied the approved held-rise controls and bot timing to Stick Man Stars, updated its control instructions and refreshed its walkthrough. Existing artwork, music, voices and engine credits remain.
- **Cryptex compartment closure (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, revised the core ceiling, fixed retaining frame, assembly instructions, desk model and regression checks. Existing hidden artwork and font credits remain unchanged.
- **Lucky Cat held-rise jumping (November 15, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, revised the hero controls, crossing geometry and bot routes, and refreshed recorded play. Existing artwork, music and engine credits remain.

- **Selective game VOC rates (November 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented spectral measurements, the study-matched Hann-windowed sinc filter, explicit non-voice generated-effect selection, regression checks and listening previews. Existing recordings, voices, synthesis and music retain their credits.
- **Short Starter plaque posts and lesson approaches (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, limited plaque mounts to short grounded supports across both converted Starter batches, placed Beams and Fog labels before their examples, and lowered Around the Room obstacles and coins for single jumps. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, also applied the approved micro-sign mapping to the seven graduations, preserving their themed halls, course demonstrations and gameplay blocks. No new third-party material was added. **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, applied the approved micro-sign mapping to Take the Wheel; Teach, Test, Twist; Seeds and Nests; Three Tokens; Throw It; Make a Title; Maps Within Maps; Twinkle, Twinkle; and Under the Hood, preserving gameplay geometry, sounds, music and the title demo recording.

- **Specials timer visibility repairs (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, repeated the existing countdown artwork, added small five-light copies in the same inks, and checked alternate camera heights in Pass the Pie and The Thank-You Parade and revised Pass the Pie’s first kick-bag timing. Existing art, music, voice and engine credits remain; no third-party material was added.
- **Lucky Cat steady crossings and visible bell meters (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added runged approaches within three crossings, repeated compact woodcut bell meters without changing gate timing, and verified recorded play. Existing artwork, music and engine credits remain.

- **Crossing clearance (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, adjusted doorway approaches for one-key-at-a-time movement. Existing artwork, music and engine credits remain. No third-party material was added.

- **Next Door toe countdown (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added woodcut countdown plaques beside Old Mossback’s toe in The Mountain Moved Next Door, using its existing palette and block clocks without changing passage timing. No new third-party material was added.
- **The Noodle Observatory exit countdown lights (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, made the five-light indicators and their code, reusing the game’s palette and unused block slots while preserving its opening clocks. Existing art, music and engine credits remain. No third-party material was added.

- **Pass the Pie level card layout (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, wrapped long chapter and payback subtitles inside their text areas, preserving every word and the existing artwork. No third-party material was added.
- **Pass the Pie card heading contrast (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, changed the Main Street and Big Gobble small headings to the existing dark ink. Existing art, words, music and engine credits remain; no third-party material was added.

- **Editor DOS limit feedback (November 16, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added instrument-bank, scene-link and VGA channel limit messages and node-only regression tests. No third-party material was added.
- **Offline copy no longer lists hidden walkthrough data (November 18, 2026):** The finding was made by OpenAI Codex (GPT-6.2 Astra); the fix and its regression tests are by Claude Sonnet 5.5, directed by Lewis Moten. No third-party material was added.

- **Adversarial review fixes (November 18, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, fixed animation-loop checking, offline copy controls, ZIP comment handling, archive cancellation and the Pages publishing lease, and added regression tests. The findings were reviewed by OpenAI Codex (GPT-6.2 Astra) and verified by Claude Sonnet 5.5. No third-party material was added.

- **Small review fixes (November 18, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, fixed malformed Level check reasons, terminal block chains, privacy sweep output, firmware paths and plaque capacity checks, with regression tests. The findings were made by OpenAI Codex (GPT-6.2 Astra). No third-party material was added.

- **Tour check prerequisites (November 18, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added fresh-worktree prerequisite diagnostics, preparation documentation and Node-only regression tests, and corrected the checker’s step budget and held-action wait. No tour content or third-party material was added.

- **Starter scene sequence extraction (November 18, 2026):** OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, extracted the shared Starter level links and title entry into `games/kit/starter/sceneSequence.ts` and updated its callers. No third-party material was added.

- **Level check panel organization (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, split the existing level check panel into modules by responsibility. No new third-party code or assets were added.

- **Offline dialog reopening (November 18, 2026)**: OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, added early saved-tier rendering, batched cache verification and regression tests. No third-party material was added.

- **Game hosting and color reduction documentation (November 19, 2026)**: OpenAI Codex, directed by Lewis Moten, clarified CORS headers on missing files, save IDs within a game list and optional color reduction checkpoints.

- **Starter move lessons (November 21, 2026)**: OpenAI Codex revised the lift, dash and duck obstacles, their routes and regression checks.

- **Starter entrance fixes (November 20, 2026)**: OpenAI Codex adjusted entrance floors and added left-first play checks.

- **Preview colors, offline video and tooling (November 21, 2026)**: OpenAI Codex updated palette and text previews, Library video feedback, dependency credits checks, the privacy sweep and regression tests.
- **Game review fixes (November 21, 2026)**: Hermes Agent running OpenAI Codex (GPT-6.1 Astra), directed by Lewis Moten, corrected the Beat the Clock and First Steps lessons, refreshed the First Steps demo, updated Lucky Cat route diagnostics, corrected the Stick Man Stars lesson, signs, shed artwork and checks, kept Throw on the big touch action button, widened the hero-pair facing audit to every hero, and tightened the Flicker and Flow falls regression; OpenAI Codex restored the Heat Waves road and adjusted the Under the Hood credits.

- **Digital hint-book covers (November 21, 2026)**: Hermes Agent/OpenAI Codex adapted the cover instructions for ePub readers and added a browser regression test for both editions.

- **Technical writing review (November 21, 2026)**: OpenAI Codex clarified the embedding limits and the scope of the editor navigation study.

- **Embedding limits (November 22, 2026)**: OpenAI Codex updated the guide, name shortening, size messages, and regression tests.

- **Compact Starter sign layouts (November 22, 2026):** OpenAI Codex adapted the layouts and shared Starter plaque helper using the project’s existing tiled-sign font and artwork.

- **Programmer’s Guide chapter descriptions (November 23, 2026)**: OpenAI Codex fixed the runtime metadata and added the browser regression test.

- **SDK consumer-check documentation (November 22, 2026)**: OpenAI Codex clarified package sources, build steps, and test dependencies in the scripts README.

## Archived sources from the credits and manual

- <https://lewismoten.com/> ([Archived Lewis Moten’s website](https://web.archive.org/web/20261007233234/https://lewismoten.com/))
- `https://aderack.com/game-maker/index.php?title=List_of_Game-Maker_games` ([Archived Game-Maker Archive wiki game list](https://web.archive.org/web/20260807224837/https://aderack.com/game-maker/index.php?title=List_of_Game-Maker_games))
- <https://www.mobygames.com/group/10554/game-engine-rsd-game-maker/> ([Archived MobyGames RSD Game-Maker catalog](https://web.archive.org/web/20250405165801/https://www.mobygames.com/group/10554/game-engine-rsd-game-maker/))
- <https://www.mazeguy.net/blobs1.html> ([Archived Mazeguy’s Invasion of the Blobs page](https://web.archive.org/web/20260921212325/https://www.mazeguy.net/blobs1.html))
- <https://www.glorioustrainwrecks.com/node/7454> ([Archived Glorious Trainwrecks Game-Maker Source Release Jam](https://web.archive.org/web/20260122012324/https://www.glorioustrainwrecks.com/node/7454))
- <https://www.dosgamesarchive.com/related-games/game-maker> ([Archived DOS Games Archive Game-Maker list](https://web.archive.org/web/20260717235002/https://www.dosgamesarchive.com/related-games/game-maker))
- <https://effluviaofascatteredmind.blogspot.com/2011/06/rsd-gamemaker.html> ([Archived Effluvia of a Scattered Mind article on RSD GameMaker](https://web.archive.org/web/20261108011509/http://effluviaofascatteredmind.blogspot.com/2011/06/rsd-gamemaker.html))
- <https://github.com/openai/whisper> ([Archived OpenAI Whisper repository](https://web.archive.org/web/20261121073154/https://github.com/openai/whisper))
- <https://www.npmjs.com/package/kokoro-js> ([Archived kokoro-js npm package](https://web.archive.org/web/20250405051358/https://www.npmjs.com/package/kokoro-js))
- <https://github.com/ggml-org/whisper.cpp> ([Archived whisper.cpp repository](https://web.archive.org/web/20261027101424/https://github.com/ggml-org/whisper.cpp))
- <https://github.com/dhepper/font8x8> ([Archived font8x8 repository](https://web.archive.org/web/20260418144224/https://github.com/dhepper/font8x8))
- <https://www.thegamecrafter.com> ([Archived Game Crafter website](https://web.archive.org/web/20261117031815/https://www.thegamecrafter.com/))
- <https://github.com/lewismoten/Tiny-Pockets-Press> ([Archived Tiny Pockets Press repository](https://web.archive.org/web/20261104182208/https://github.com/lewismoten/Tiny-Pockets-Press))
- <https://bids.github.io/colormap/> ([Archived BIDS colormap project](https://web.archive.org/web/20261012165653/https://bids.github.io/colormap/))
- <https://homestarrunner.com/> ([Archived Homestar Runner website](https://web.archive.org/web/20261117175701/https://homestarrunner.com/))
- <https://modelcontextprotocol.io/> ([Archived Model Context Protocol introduction](https://web.archive.org/web/20261122130336/https://modelcontextprotocol.io/docs/2026-07-28/getting-started/intro))
- <https://webmachinelearning.github.io/webmcp/> ([Archived WebMCP specification](https://web.archive.org/web/20261116090024/https://webmachinelearning.github.io/webmcp/))
- <https://www.rfc-editor.org/info/rfc2083/> ([Archived PNG specification (RFC 2083)](https://web.archive.org/web/20261116121118/https://www.rfc-editor.org/info/rfc2083/))
- <https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/NOTICE.md> ([Archived Game-Maker Sandbox Edition notices](https://web.archive.org/web/20261114070511/https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/NOTICE.md))
- <https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/LICENSE> ([Archived Game-Maker Sandbox Edition license](https://web.archive.org/web/20261122130343/https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/LICENSE))
- <https://github.com/googlefonts/caveat> ([Archived Caveat font repository](https://web.archive.org/web/20261014040614/https://github.com/googlefonts/caveat))
- <http://scripts.sil.org/OFL> ([Archived SIL Open Font License](https://web.archive.org/web/20080821114713/http://scripts.sil.org/OFL))
- <https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/docs/embed.md> ([Archived Game-Maker Sandbox Edition embedding guide](https://web.archive.org/web/20261122125817/https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/docs/embed.md))

- **Editor asset references (November 22, 2026)**: OpenAI Codex updated reference links, replacement and deletion messages, and regression tests.

- **Editor animation dependencies (November 22, 2026)**: OpenAI Codex reviewed asset dependency visibility, added scene-paired character and monster graphics links, and wrote browser regression coverage and the review report. No third-party material was added.

- **Programmer’s Guide chapter pager (November 23, 2026)**: OpenAI Codex fixed the chapter links and wrote the browser regression test.

- **Lightning and Quicksand jump instructions (November 23, 2026)**: OpenAI Codex revised the help screens and manuals and wrote regression tests for early and airborne releases when climbing the ditch steps and escaping both kinds of sand.

- **Screen-reader announcements (November 23, 2026)**: OpenAI Codex reviewed and revised announcement handling for editor controls and imports, offline downloads, hosted saves, desk tools, printable viewers, and the Pi remote, and wrote the offline download regression test.

- **Publication continuity (November 23, 2026)**: OpenAI Codex corrected the Starter cast description, disk-release descriptions, the Tune-Up newsletter preview, and the printed model year of THE CHEZ.

- **Editor shared asset warnings (November 23, 2026)**: OpenAI Codex updated Scene Maker backdrop references and map brush deletion text and wrote the regression test.

- **Map overview and picture labels (November 23, 2026)**: OpenAI Codex clarified the editor text for stored map grids and screen-sized crops.

- **Printable cut guides (November 24, 2026)**: OpenAI Codex corrected the printed cut line around small sheets.
- **Honors dialog (November 24, 2026)**: OpenAI Codex fixed the earned diploma layout on phones.

- **Under the Hood**: OpenAI Codex wrote Lian’s story introduction and its regression test.
- **Final Curtain evidence sheet (November 26, 2026)**: OpenAI Codex added keyboard card selection and tested the spyglass lens placement.
- **Meet the Monsters ending (November 25, 2026)**: OpenAI Codex corrected the monster count and tested it against the level maps.
- **Throw It demo check (November 25, 2026)**: OpenAI Codex updated the title demo validator and wrote its missing-projectile regression test.

- **Getting started dialog (November 25, 2026)**: OpenAI Codex fixed the touch target sizes and wrote the browser regression test.

- **Beat the Clock disk license (November 26, 2026)**: OpenAI Codex corrected the game title and wrote the regression test.

- OpenAI Codex documented The Thank-You Parade's contributor tools and tested the command list.

- **Release version checks (November 26, 2026)**: OpenAI Codex fixed the release cutter's version ordering and wrote its downgrade regression test.
- **Color Doors gallery cards**: OpenAI Codex revised the blue-yellow hint and tested the copy limit for all five gallery cards.

- **Specials calendar (November 26, 2026)**: OpenAI Codex fixed overnight availability and wrote the boundary tests.
- **Embroidery compilation limits (November 25, 2026)**: OpenAI Codex added step validation, generation limits and regression tests.
- **Embroidery EXP reader (November 25, 2026)**: OpenAI Codex added incomplete-record checks and regression tests.
- **Walkthrough maze walker (November 30, 2026)**: OpenAI Codex (GPT-6.2 Astra) wrote the regression test for short steps in a corridor.
- **DAST index width (November 30, 2026)**: Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten, fixed the all-games DAST index page overflowing a 320 px phone viewport and added a regression test.

- **Cross-engine smoke completion (November 30, 2026)**: OpenAI Codex (GPT-6) fixed successful flow completion reporting and wrote the WebKit timeout regression test.
- OpenAI Codex (GPT-6.2 Astra) fixed time validation for SPECIALS DATE and wrote the regression test.
- **Library shelf targets (November 30, 2026)**: OpenAI Codex (GPT-6) adjusted the row count to fit the shelf height and wrote the browser regression test.
- **Pocket host segment timing (November 30, 2026)**: OpenAI Codex (GPT-6) confirmed the scene-clock reset, fixed pending walkthrough key timing and wrote the regression test. No third-party material was added.
- **Exit-tick voice reads (November 30, 2026)**: OpenAI Codex (gpt-6.1-sol) fixed pending slow-PC voice reads at scene exit and wrote the fake-clock regression tests.
- **Pocket level color check (November 30, 2026)**: OpenAI Codex (GPT-6.2 Astra) connected the host check to the firmware renderer and wrote the byte-order regression test. Claude Sonnet 5.5 (Anthropic) later made the check compare exact RGB565 words, run the firmware's own palette refresh, byte-swap setting and off-origin redraws, and added the regression tests.

- OpenAI Codex (GPT-6.2 Astra) corrected the block animation lesson’s water figure and descriptions, removed the unused torch wall, and tested the rendered tiles and figure generator.
- OpenAI Codex (GPT-6) added the road-height check and its regression tests for the Heat Waves entrance walk.
- OpenAI Codex (gpt-6.2-astra) optimized the editor’s scene partner lookup and wrote its regression test.
- OpenAI Codex (gpt-6.2-astra) wrote the regression test for the locked achievement hint.
- **In The Year 2000! key ring and car-gate check (November 26, 2026)**: OpenAI Codex rewrote the manual and printable directions for the CitiCar's three gates, corrected the key ring's note in the source, moved the gate flow check into its own module and wrote its tests.
- **Fireworks Night manual (December 2, 2026)**: OpenAI Codex, with Claude Sonnet 5.5 (Anthropic), clarified that the three big fireworks share a cycle but not their moves or timing, and wrote the manual text test.
- **Out Loud level 3 notes (December 2, 2026)**: OpenAI Codex, with Claude Opus 5.5 (Anthropic), explained the farewell speaker and its sound set in the level notes.
- **Lightning manual (December 2, 2026)**: OpenAI Codex corrected where the bolt ends, beside the hill, and wrote the test that keeps the sign clear of the hill.

- OpenAI Codex (gpt-6.1-terra) fixed cancellation of delayed offline reload checks and wrote browser regression tests.
- OpenAI Codex (gpt-6.1-sol) found that stopping OFFLINE.EXE could still reload the page. OpenAI Codex (gpt-6.2-astra) fixed it and wrote the regression test.
- OpenAI Codex (gpt-6.1-sol) found the keyboard focus loss after canceling an offline reload. OpenAI Codex (gpt-6.2-astra) fixed it and added the browser regression test.
- OpenAI Codex (gpt-6.1-sol) found the offline reload cancellation races, stopped EXE download publication, stale reload controls and download keyboard focus loss (Q541–Q545). OpenAI Codex (gpt-6.2-astra) fixed them and wrote the regression tests.
- OpenAI Codex (GPT-6.1 Sol) fixed OFFLINE.EXE input leaking into later menu actions and offline pointer publication after cancellation (Q546–Q547), and wrote the unit and Chromium regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed cancellation during an unanswered offline persistence request, shared pending removal across reopened dialogs, preserved successful deletion after inventory refresh failures (Q548–Q550), and wrote the unit and Chromium regression tests.
- OpenAI Codex (gpt-6.1-sol) fixed text input interrupt dispatch and stopped reader cleanup, strengthened the offline dialog Cancel assertions, and wrote the unit and Chromium regression tests (Q551–Q553).
- OpenAI Codex (gpt-6.2-astra) found and fixed the tour's loss of keyboard focus when Back becomes disabled and wrote the Chromium regression test.
- OpenAI Codex (gpt-6.2-astra) found and fixed a held Enter on the tour's disabled Back button reversing direction into Next, and wrote the Chromium regression test.
- OpenAI Codex (gpt-6.2-astra) found the overlapping Enter and Guides menu issues. OpenAI Codex (GPT-6.2 Astra) fixed them, clarified the release note, and wrote the Chromium regression tests.
- OpenAI Codex (GPT-6.2 Astra) fixed keyboard dismissal of the More pages and settings menu and wrote its Chromium regression test.
- OpenAI Codex (GPT-6.1 Sol) shortened waits in the diploma refresh, offline EXE cancellation, and tour recording regression tests.
- OpenAI Codex (GPT-6.2 Astra) reviewed technical writing and clarified offline play messages, the replay API guide, editor controls and backups, game checks, and native download instructions.
- OpenAI Codex (GPT-6.2 Astra) clarified the damaged gzip import error and tested malformed archives, legacy game packs, and saves.
- OpenAI Codex (GPT-6.2 Astra) reviewed browser storage and outgoing requests, revised the Privacy page and updated the storage inventory check.
- OpenAI Codex (GPT-6.2 Astra) traced and removed unused exports in the game kit and save editor data modules.
- OpenAI Codex (GPT-6.2 Astra) found and fixed DOS player color patches accepting inherited selector names and sparse RGB arrays, and wrote the regression tests.
- OpenAI Codex (GPT-6.2 Astra) wrote browser tests for opening the Programmer’s Guide beside the Library TV and changing speed by keyboard in First Steps. OpenAI Codex (GPT-6) later added bounded Tab navigation and regression cases for buttons removed from the Tab order.
- OpenAI Codex (GPT-6.2 Astra) fixed Library shelf focus after resizing, separated the notebook from short-room shelf targets, added direct mobile target-size checks, and disposed player toolbar listeners, with browser regression tests.
- Mercury Quill (Claude Sonnet 5) fixed the hanging selector in the short-room Library test for that change.
- OpenAI Codex (gpt-6.2-astra) found and fixed Library clicks opening the wrong object after a resize and reader dismissal losing shelf focus, and tested both behaviors and the stocked shelf’s Notebook hit area (Q564–Q566).
- OpenAI Codex (gpt-6.2-astra) found and fixed the duplicate Library Notebook dialog and Joe’s clipped phone name tag, wrote their Chromium regression tests, and corrected the short-room test credit (Q567–Q569).

- OpenAI Codex (GPT-6.1 Sol) fixed linked-game checking cancellation through ZIP, pack and HTML decoding and wrote the unit and Chromium regression tests (Q580).
- OpenAI Codex (gpt-6.2-astra) fixed cancellation while reading ZIP archives with many small stored entries and wrote the byte and time budget regression tests (Q581).
- OpenAI Codex (gpt-6.2-astra) added cancellable reading of linked HTML's external images and text screens and wrote the version 2 Chromium regression tests (Q582).
- OpenAI Codex (gpt-6.2-astra) made linked text-screen decoding interruptible, batched cancellation checks across small screens, and wrote the regression tests (Q584).
- OpenAI Codex (gpt-6.2-astra) fixed ZIP cancellation during directory scans and entry reads, bounded stored-file copies, and wrote the regression tests (Q585).
- OpenAI Codex (gpt-6.2-astra) preserved literal DOS text entities across chunk boundaries and skipped unlisted images in linked-game import, and wrote the regression tests (Q587).
- OpenAI Codex (gpt-6.2-astra) honored queued Cancel after a linked page's last external image and wrote the Chromium regression test (Q588).
- OpenAI Codex (gpt-6.2-astra) added literal character-reference and chunk-boundary export/import regression tests (Q589).
- OpenAI Codex (gpt-6.1-sol) fixed a pending ZIP CRC check that could resolve after cancellation and wrote the regression tests (Q590).
- OpenAI Codex (gpt-6.1-sol) honored queued Cancel after a linked page's last text screen and wrote the Chromium regression tests (Q591).
- OpenAI Codex (gpt-6.1-sol) fixed FLAGS snapshot omission after unreadable progress inputs and wrote the Chromium regression tests (Q594).
- OpenAI Codex (gpt-6.1-sol) corrected FLAGS recovery instructions for unreadable backup files and wrote the regression tests (Q600).
- OpenAI Codex (GPT-6.2 Astra) found and fixed the overwrite when restoring a deleted game over a newer save and wrote the browser regression tests.
- OpenAI Codex (GPT-6.2 Astra) added regression coverage for single-game Delete when the shelf write fails, Recently deleted counts, and the desk’s save-first wording.
- OpenAI Codex (gpt-6.2-astra) fixed the loss of the live BBS caller record after a failed FLAGS restore and wrote the Chromium regression test (Q601).
- OpenAI Codex (GPT-6.2 Astra) found and fixed the keyboard focus escape in the save-before-leaving dialog and wrote the Chromium regression tests (Q627).
- OpenAI Codex (GPT-6) clarified the linked-game import's missing-game-file message and wrote its regression test for loose files and ZIP archives.
- OpenAI Codex (GPT-6) fixed unreadable errors from damaged exported-page gzip data and invalid text character numbers, expanded the malformed-reader test matrix, and made the regression fixtures. The compressed test copy of `cd/gameware/donut/donut.gam` contains game data by Eric-Jon Waugh, as credited in the [game's own credits](cd/gameware/donut/donutc.txt). OpenAI Codex (GPT-6) traced the fixture to that file and corrected its attribution.
- OpenAI Codex (gpt-6.2-astra) added touch:x,y intent-rule support backed by a headless touched-cell event log, and wrote the regression tests (U3).
- OpenAI Codex (GPT-6.2 Astra) added the editor’s missing starter-level notice, confirmation for renaming a game to a name already in use, and regression tests.
- OpenAI Codex (gpt-6.1-sol) diagnosed the Take the Wheel and Drop Down slower-hands discrepancies, fixed the explorer’s crate progress and paced steering routes, and wrote regression tests.
- OpenAI Codex (gpt-6.2-astra) verified paced steering across the Main Street fork in Stick Man Stars and added the scene to the slower-hands regression tests.
- OpenAI Codex (gpt-6.2-astra) added the opt-in slower-hands test command, its verifier reminder, and a replay check for the Main Street exit cell.
- OpenAI Codex (gpt-6.2-astra) bounded the slower-hands route tests by explored places, reported ordinary playtest failures in slower-hands findings, and wrote the regression tests.
- OpenAI Codex (gpt-6.2-astra) reproduced and fixed early key changes on Slower hands routes and trap confirmation exceeding the Level check budget, and wrote the regression tests (Q783/Q784).
- OpenAI Codex (gpt-6.2-astra) fixed the Slower hands warning filter for ordinary playtest failures and added regression coverage.
- OpenAI Codex (gpt-6.1-sol) strengthened Take the Wheel’s paced-steering regression, corrected search-stop and playtest-failure wording, and wrote the regression tests (Q732–Q734).
- OpenAI Codex (gpt-6.2-astra) found and fixed a race that changed a submitted backup restore from Merge to Replace and wrote the Chromium regression test.
- OpenAI Codex (gpt-6.2-astra) updated Take the Wheel’s title demo, adjusted the timeout for the DAST report preservation test, and fixed and tested the disk comparison summaries for reordered text and renamed animations.
- OpenAI Codex (gpt-6.2-astra) fixed the DOS view switch for saved projects and wrote its regression tests.
- OpenAI Codex (gpt-6.2-astra) fixed default exit and arrival placement in the map editor and wrote the regression tests.
- OpenAI Codex (GPT-6.1 Sol) found and fixed the tools PNG reader accepting unsupported interlaced images and wrote the Adam7 regression test.
- Claude Opus 5.5 (Anthropic) moved the trinket renders' and badge look-alike report's RGBA PNG writers into the tools package as `pngFromRgba` and wrote its regression tests.
- Claude Opus 5.5 (Anthropic) fixed the Level check panel, toast, report dialog, and checklist/CSV status to mark a failed Slower hands playtest as incomplete exploration, not a dismissed design choice, and wrote the regression test.
- Claude Opus 5.5 (Anthropic) fixed editor previews using the wrong scene's palette for a file stored under its CD alias (such as Orb's orb_l1.chr) and wrote the regression test.
- OpenAI Codex (GPT-6.2 Astra) fixed cancellation during local HTML game decoding and wrote the regression test.
- OpenAI Codex (gpt-6.2-astra) corrected the stored-theme setup and palette checks in the Sound Boaster switch and Library TV browser tests.
- OpenAI Codex (GPT-6.2 Astra) updated the dialog layout check to wait for the selected Saves and scores chip.
- OpenAI Codex (GPT-6.2 Astra) moved the Library’s stacks label clear of Joe and added its browser regression check.
- OpenAI Codex (gpt-6.2-astra) documented the level generator modules and sign fonts and updated the editor shell and assistant recipe indexes.
- OpenAI Codex (GPT-6.2 Astra) checked phone touch targets and increased their height in the Play Level menu and the achievements reset controls.
- OpenAI Codex (gpt-6.1-sol) fixed Level check trap confirmation across different inventory states and route searches continuing confirmation after reaching their goal, and wrote the regression tests (Q811/Q812).
- Claude Opus 5.5 fixed Level check trap confirmation clearing places reached by spending a counter one way, and wrote the regression test (Q818).
- Claude Opus 5.5 fixed guided tours pointing at a control scrolled out of its own scrolling box (the home collection tabs on phones, the box viewer's sticker row) and wrote the regression test.
- OpenAI Codex (gpt-6.2-astra) found and fixed the false Level check warning after a counter refill and repeated graph scans during trap confirmation, and wrote the regression tests (Q1074/Q1075). The Level check uses the Kosaraju–Sharir algorithm to group resting places that can reach one another. The implementation in `web/src/editor/check/stuckGraph.ts` is part of this project's MIT-licensed code.
- OpenAI Codex (GPT-6.2 Astra) fixed held Enter on the Import history and Damaged copies launchers, updated browser test port selection, and added checks for stale fast-test exclusions.
- OpenAI Codex (GPT-6.2 Astra) updated the Delete scene confirmation to name the map kept for Undo and wrote its browser regression test.
- OpenAI Codex (GPT-6.2 Astra) consolidated game selection and page preparation in the Linux, Mac, and Windows download commands.
- OpenAI Codex (GPT-6.1 Sol) checked tool options against their documentation and added missing command examples and debugging settings to the scripts and game kit READMEs.
- OpenAI Codex (GPT-6.2 Astra) fixed cancellation during local ZIP scanning and extraction and wrote the regression tests.
- Claude Opus 5.5 identified order-dependent Level Map grouping and suggested checking all game disks. OpenAI Codex (GPT-6.2 Astra) stabilized the grouping, fixed the whole-map crop for merged wrapped levels, and wrote the regression tests and fixture generator.
- OpenAI Codex (GPT-6.2 Astra) switched the old-web screenshot renderer to bundled Chromium and updated browser cleanup in development scripts and tests.
- OpenAI Codex (GPT-6.1 Sol) rechecked tool documentation and documented the Level Map rescan and native-download output options.
- OpenAI Codex (GPT-6.1 Sol) preserved touch actions during recording, kept landscape key labels inside their buttons, and added browser regression coverage.
- Claude Opus 5.5 paged recording touch actions to the space below the toolbar, fit the 320 px recording player's system keys and speed menu, fell back to the key name for action names too wide for their button, and extended the browser regression test to tap each action and pad direction.
- OpenAI Codex (GPT-6.2 Astra) fixed keyboard focus after walkthrough practice and Enter on Done during play, and wrote the browser regression tests.
- OpenAI Codex (GPT-6.2 Astra) profiled repeated Cast visits, fixed cleanup of the progress labels and stage, and added the listener regression test. OpenAI Codex (GPT-6) verified the fix and released the Cast page when switching to the desk.
- Claude Opus 5.5 diagnosed development-only Editor Play memory retention. OpenAI Codex (GPT-6.1 Sol) released the dev-log callbacks and browser debug reference when players finish, guarded delayed imports and aborted frames, and wrote the regression tests.
- OpenAI Codex (gpt-6.2-astra) fixed the ROOMFIX safe reset and GMCRACK storage updates and wrote the regression tests for failed reads and changes from another tab.
- Claude Opus 5.5 rechecked the guided tours after the December UI changes, kept the phone editor tour's ring on the breadcrumb's file name and the Library tour's ring on the stacks behind Joe, and wrote the regression tests.
- Claude Opus 5.5 added the block editor's Uses tab to the guided tour and its What's new list, and updated the What's new tests.
- Claude Opus 5.5 rechecked the editor's project workflows and made Duplicate, Make an optimized copy and Make it smaller name the home list the new game is filed under, and wrote the regression test.
- OpenAI Codex (GPT-6.1 Sol) fixed ACHIEVE.EXE description wrapping and wrote the width-boundary and catalog regression tests.
- OpenAI Codex (GPT-6.2 Astra) updated Level check trap and coverage findings, the guide, and the dismissal regression tests.
- OpenAI Codex (GPT-6) traced the stale Level Maps hashes, clarified the freshness test, and added a missing-disk check to the scanner.
- OpenAI Codex (GPT-6) consolidated the tools package's PNG chunk framing and browser compression and added regression tests and documentation.
