Time format is ISO 8601 with UTC offset. All timeline entries are Sunday, November 29, 2026.

# Q503 · Protect existing game copies

All three high-priority findings from the review of `e68108963` are fixed in the working tree on `feature/fix-q503-importcopy-highseverity-1129`.

## Changes

1. A DOS designer resolves its working project before reading a palette or another game file. Subsequent loads, file lists and saves use that project. The leave dialog names the project. If the buffer still comes from the CD, Save creates a fresh project. A failed save keeps the designer open.
2. The home page, Today’s web and DOS rank a recorded catalog origin first. Filename fallback applies to older projects without a known origin or import history. With several filename-only candidates, the web chooser has no default project and DOS asks which named folder to open. Quiet DOS resolution returns no destination.
3. Reopening a linked project fills missing import metadata and preserves its rating, note, edit date and any existing source. A removed game's note is restored only when a new project is created.

The Pages release fragment describes the changes. `NOTICE.md` credits OpenAI Codex (GPT-6.2 Astra) for the review, fixes and regression tests.

## Verification

- 2026-11-29T20:32:37+00:00 — Checked the latest 20 commits, searched recent local refs and GameMaker reports for Q503 and importcopy, and confirmed HEAD and origin/develop both pointed to the reviewed merge. The only matching commits were the original import-copy branch merges.
- 2026-11-29T20:35:29+00:00 — Ran the new regressions on the original code. Sample lost its second palette byte, Tutor was selected as Sample, quiet mode chose between ambiguous folders, and the live five-star route note became the removed one-star note.
- 2026-11-29T20:39:11+00:00 — Ran Chromium against the worktree with the shipped Sample palette and Sample and Tutor game files. After clicking Save, IndexedDB held `[0,53,37]` in the chosen home project. With an already dirty CD buffer, IndexedDB held `[0,53,0]` at home and `[0,0,37]` in a second project. Enter opened Sample after a current or legacy Tutor import.
- 2026-11-29T20:43:03+00:00 — Replayed the final regression tests in a scratch tree of the original merge. All nine expected regression cases failed, including the separate file-picker read and both forms of the Tutor import.
- 2026-11-29T20:43:51+00:00 — All 322 focused tests passed in 23 suites. The link-in tests retained both “Keep my route” (five stars) and “Discarded route” (one star) and preserved an existing source. The import notes suite also verified restoration on a newly created project.
- 2026-11-29T20:45:04+00:00 — Changed-file Prettier and ESLint, the whole web project’s `npx tsc --noEmit -p .`, and `git diff --check` all passed. Prettier ran in check, write and check order.

The focused test command ran from `web/`.

```sh
npx vitest run src/linkIn src/imported test/homeCopies.test.ts src/editor/shell/homeImport.test.ts src/desk/desk.test.ts src/retro/computer/folders.test.ts src/retro/leaveProgram.browser.test.ts src/retro/saveFirst.test.ts src/retro/hacks/playHackDisk.test.ts test/integratorLayout.test.ts src/dosPage/boundary.test.ts
```

## Coverage limits

Chromium exercised the production work area, folder resolver, leave dialog, project storage and web copy chooser. The DOS harness supplied the CD catalog, DOS key presses and program-stop responses. A complete VGA editing session, physical DOS hardware and the full repository verification suite were outside this run.

The browser fixtures and their isolated Vite servers closed after testing. Port 5173 was untouched. Changes are uncommitted for the lead.

Fix Q503: preserve designer edits, catalog copy identity, and linked game notes
