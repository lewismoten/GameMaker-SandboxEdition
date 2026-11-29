# Game copy fixes

All four fixes are in the worktree, uncommitted. The first command was `git log --oneline -10`. Its newest commit was `d48ec3e4f`, and none of the ten entries covered these fixes.

## Timeline

- Sunday, November 29, 2026, 16:18 UTC — checked the history and started the full root `npm ci`. The install succeeded with zero audit findings.
- Sunday, 16:22 UTC — ran the first checks. Ten Vitest suites passed (69 tests). The desk suite failed during collection because an unrelated room animation accessed browser-only `matchMedia`. ESLint flagged an empty destructuring pattern in the new browser fixture. Prettier and TypeScript passed.
- Sunday, 16:23 UTC — mocked the room props in the desk unit test and corrected the fixture. The isolated desk rerun passed all four tests.
- Sunday, 16:25 UTC — ran the final focused suite, including the legacy fingerprint and installed-folder cases. All 76 tests passed.

## What changed and why

1. **Linked edits.** The confirmation names the existing project and focuses **Open my copy**. **Make another copy** creates a project and **Cancel** exits. Matching uses the import fingerprint for live projects. A link-in receipt from another origin is excluded. For an older receipt without a fingerprint, the same origin and main `.gam` filename identify a candidate. This lets someone resume work even if they edited the files.
2. **ZIP recognition.** Link-in saves now call `noteImport` with the origin and the fingerprint of the unpacked game. A later ZIP import recognizes that copy, and a linked edit can offer a prior ZIP import. Opening an older linked copy backfills its missing fingerprint when its stored game data verifies the match.
3. **Desk disks.** Today’s web opens a personal disk directly. A catalog disk uses the home page’s `chooseCopy` before loading its files. Selecting an existing project or canceling skips the save. A new copy remembers the catalog ID. The desk loads the chooser and editor project code on demand.
4. **DOS folders.** A CD or read-only disk uses `copiesOf` to find the newest matching personal project and offers its actual hard-disk directory, including any numbered suffix. An installed folder remains available when there is no matching personal copy. New copies record the catalog ID. The folder listing carries the project summary so this lookup needs only one project-list read.

Added a Pages release note and credited OpenAI Codex (GPT-6) in `NOTICE.md`.

## Verification

The root install and all final checks passed. From `web/`, Prettier checked the changed TypeScript and Markdown files, ESLint checked the changed TypeScript files, and `npx tsc --noEmit -p .` checked the whole web project. ESLint and TypeScript ran with an 8 GB Node heap limit. `git diff --check` passed.

The final Vitest command ran from `web/`:

```sh
npx vitest run src/linkIn test/homeCopies.test.ts src/editor/shell/homeImport.test.ts src/desk/desk.test.ts src/retro/computer/folders.test.ts src/dosPage/boundary.test.ts src/imported/alreadyHave.test.ts --reporter=verbose
```

The Chromium test exercised the actual confirmation buttons, Enter, and Escape. The dialog fit at 375, 390, and 1440 pixels wide in light and dark modes and passed the repository’s axe dialog check in each configuration. The project-flow tests used a mocked store. Chromium closed after the tests.

<details>
<summary>All 76 passing tests, grouped by file</summary>

**`src/desk/desk.test.ts`** (4 passed)

- opens a personal disk directly
- honors the copy choice undefined without loading the disk
- honors the copy choice {"id":"held","name":"My Nebula","gam":"nebula.gam","updated":1} without loading the disk
- saves the fresh copy and remembers its catalog origin when requested

**`src/dosPage/boundary.test.ts`** (2 passed)

- the DOS page and the PC core — dosPage/dosPage.ts reaches nothing under desk/
- the DOS page and the PC core — retro/computer.ts reaches nothing under desk/

**`src/editor/shell/homeImport.test.ts`** (21 passed)

- names the damaged file in the import panel and leaves the project unsaved
- explains an empty ZIP upload without creating a project
- shows both colliding loose MAP paths in the No game found dialog without creating a project
- cancels during HTML read before saving or navigating
- cancels during ZIP extraction before saving or navigating
- cancels during Opening before saving or navigating
- shows a dismissible save error for disk.zip when saving rejects with null
- shows a dismissible save error for disk.zip when saving rejects with undefined
- shows a dismissible save error for LEVEL.MAP when saving rejects with null
- frees the library at once and refreshes it when Escape is pressed while saving disk.zip (0 missing)
- frees the library at once and refreshes it when Close is pressed while saving disk.zip (0 missing)
- frees the library at once and refreshes it when Escape is pressed while saving LEVEL.MAP (0 missing)
- frees the library at once and refreshes it when Close is pressed while saving LEVEL.MAP (0 missing)
- frees the library at once and refreshes it when Escape is pressed while saving disk.zip (1 missing)
- frees the library at once and refreshes it when Close is pressed while saving disk.zip (1 missing)
- tells a save failure in a toast after the panel was closed while saving
- lists a failed duplicate without counting it as a copy after saving the next game
- uses generic cancellation while reading a blank HTML file
- stops reading loose files when Cancel is pressed during the first read
- canceling a held single-game folder leaves the library alone
- canceling a held single-game ZIP leaves the library alone

**`src/imported/alreadyHave.test.ts`** (5 passed)

- alreadyHave — finds the game with the same .gam files
- alreadyHave — tells players apart when both are known
- alreadyHave — finds nothing for a new game or a game with no .gam
- heldText — names the game already held
- heldText — says nothing for a new game or one whose project is gone

**`src/linkIn/dialogs.browser.test.ts`** (2 passed)

- wraps the requesting hostname at phone and desktop widths in both color schemes
- offers the named copy first and returns the chosen edit action

**`src/linkIn/fetchGame.test.ts`** (3 passed)

- passes cancellation to fetch and cancels and releases its body reader
- stops starting referenced-file downloads after cancellation
- reports aborted body reads as cancellation even when reader cleanup also rejects

**`src/linkIn/protocol.test.ts`** (15 passed)

- parseLinkRequest — reads ?open with its target and mode
- parseLinkRequest — reads the hash form, and resolves a relative address against the page
- parseLinkRequest — defaults to play and leaves an unknown target to the visitor
- parseLinkRequest — fetches only http and https
- parseLinkRequest — reads ?receive and #/receive, with an optional sender origin
- parseLinkRequest — is undefined for every other address
- readFilesMessage — accepts ArrayBuffers and typed arrays, and its settings
- readFilesMessage — ignores bad settings
- readFilesMessage — turns away what is not a game message
- readFilesMessage — holds to the limits
- names — says where a game came from
- names — keeps whole emoji at the display and saved name limits
- names — keeps distinct hostnames with a shared prefix when the title uses all 60 units
- names — marks an oversized host and retains its domain ending
- names — cuts long names and drops empty ones

**`src/linkIn/start.test.ts`** (11 passed)

- does not fetch a linked game when download consent is declined
- waits for download consent before fetching and then asks about the inspected game
- honors the edit choice existing for a same-site copy kept before fingerprints
- honors the edit choice open for a same-site copy kept before fingerprints
- honors the edit choice cancel for a same-site copy kept before fingerprints
- keeps an edited legacy project without attributing the incoming bytes to it
- offers the new link-in copy on a second edit even after its .gam is renamed
- records the fingerprint of a new edit copy so a later ZIP import recognizes it
- records the fingerprint of a new play copy so a later ZIP import recognizes it
- offers an earlier ZIP import even after its project has been renamed
- ignores deleted projects and link-in copies received from another origin

**`src/linkIn/unpack.test.ts`** (5 passed)

- unpackGame — reads the folder’s files as they are
- unpackGame — reads a .zip, a pack and a gzipped pack the same, and drops DOS programs
- unpackGame — reads a page made by “Export as one web page”
- unpackGame — turns bad data into plain errors
- unpackGame — stops a zip that unpacks past the limit

**`src/retro/computer/folders.test.ts`** (5 passed)

- reopens the personal folder including a legacy copy (recorded origin true)
- reopens the personal folder including a legacy copy (recorded origin false)
- uses the installed folder when there is no personal copy
- can exit the prompt without opening or creating a project
- creates a copy with its catalog origin when a same-named game belongs to another disk

**`test/homeCopies.test.ts`** (3 passed)

- copies of a catalog game — finds copies made from it, newest first
- copies of a catalog game — a copy made from another game with the same .gam name is not one
- copies of a catalog game — none: an empty list

</details>

## Suggested commit message

```text
Reuse existing game copies across imports and disk editors

- Offer the existing project before making another copy for a linked edit.
- Record link-in fingerprints so ZIP imports recognize held games.
- Use the home copy chooser when opening a desk disk in today’s editor.
- Reopen matching home-page projects when editing a DOS CD or disk game.
```
