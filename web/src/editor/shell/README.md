# `editor/shell/` — Home, Starters and the project workspace

Part of the [source map](../../README.md).

The Starters tab on Home opens the Transcript dialog for course grades and its Honors tab for certificates. The workspace handles asset browsing, search, imports, saves and editor lifetime.

## Main files

- [`home.ts`](home.ts): Renders the featured game, collection tabs, library tiles, filters, imports, and focus-triggered deeper search.
- [`homeQuestions.ts`](homeQuestions.ts) loads the Starter question index and provides a retry button if loading fails.
- [`homeGames.ts`](homeGames.ts): Defines Home game models and adapts catalog entries and browser projects, retaining on-demand file and preview loading.
- [`homeFilters.ts`](homeFilters.ts): Owns Home filter controls, collection/filter state, focus-triggered deeper search, tile filtering, and home address helpers; Home supplies rendering and lifetime callbacks.
- [`homeDemoStart.ts`](homeDemoStart.ts): Gates demo inspection, notes and playback behind a painted title picture, viewport visibility and an idle callback (with a timeout). Pointer or keyboard interest can start sooner; Save-Data and reduced-data visitors use Watch demo. Replacing the game or leaving Home cancels pending work.
- [`workspace.ts`](workspace.ts): Coordinates project navigation, file operations, editor mounting/disposal, Overview, and play-test transitions.
- [`renameFile.ts`](renameFile.ts): Renames a file and updates references in the current game's scene slots. If other references still use the old name, the editor warns before renaming.
- [`importWorkspaceFiles.ts`](importWorkspaceFiles.ts) asks before replacing unsaved edits and lists incoming files that would replace assets still in use. Accepting the import applies the files and their companion sections together.
- [`workspaceSidebar.ts`](workspaceSidebar.ts): Owns sidebar rendering, filename search, remembered folds, file-list focus, and phone dismissal listeners. File actions call back into Workspace.
- [`workspacePlay.ts`](workspacePlay.ts): Owns play-test picks, copied game files, lazy player mounting, the player handle, and the return file. Workspace coordinates navigation and cleanup before mounting.
- [`overview.ts`](overview.ts): Hosts Files, Controls, DOS player, and Tools tabs; loads non-Files panels dynamically.
- [`sceneFileLabels.ts`](sceneFileLabels.ts): Adds scene names and read-only role labels to map files in Overview and the sidebar.
- [`assetBrowser.ts`](assetBrowser.ts): Builds category/file galleries with viewport-triggered thumbnails, asset commands, search, and scoped cleanup.
- [`searchIndex.ts`](searchIndex.ts): Indexes native filenames/text, companion strings, and DOS player fields in asynchronous slices.
- [`deepIndexWorker.ts`](deepIndexWorker.ts): Extracts one supplied game’s searchable text and returns request-ID-tagged results, or an empty result on failure.
- [`downloadButton.ts`](downloadButton.ts): The Download button alone, so a page that shows one loads the chooser and its exports only when it is pressed.
- [`gameHealthReport.ts`](gameHealthReport.ts): The report a health badge or note opens: every file read with its format's reader, problems grouped by kind. Loaded when pressed.
- [`damagedCopiesDialog.ts`](damagedCopiesDialog.ts): "Damaged copies…" on My games: each save kept whole after a damaged open can become a game again or go to Recently deleted.
- [`homeGraduations.ts`](homeGraduations.ts), [`homeLevel.ts`](homeLevel.ts): The Starters tab's Graduations section (padlock or earned tiles, worked out from the grades each time) and its Level picker (one stage by course-number hundreds, remembered in this browser).
- [`homeTags.ts`](homeTags.ts): Tags on the Imported list's cards and the Tag picker (curated tags for a known game, the tagger's "Suggested tags" for any other).
- [`refsFold.ts`](refsFold.ts): On a phone, folds the "Used by" and "Uses" lines into one button so the editor starts higher.
- [`transcriptDialog.ts`](transcriptDialog.ts), [`transcriptText.ts`](transcriptText.ts), [`honorsLayout.ts`](honorsLayout.ts), [`certificateImage.ts`](certificateImage.ts): The Starters' Transcript dialog (courses with grades and GPA; Honors tab with the stage certificates and the diploma). The words, the certificate layout and the picture's text are pure so they are tested; the picture is drawn on a canvas and nothing is sent anywhere.

## Loading and development

[`main.ts`](../../main.ts) loads Home directly on home routes. [`modernUi.ts`](../../modernUi.ts) opens projects and dynamically loads Workspace, without a static Home re-export.

Home search, Overview content search and sidebar filename filtering are separate flows. Play tests use copies. Dispose mounted editors and galleries when replacing them.

## Tests

Colocated coverage includes [`assetFiles.test.ts`](assetFiles.test.ts), [`assetGroups.test.ts`](assetGroups.test.ts), [`assetUsedBy.test.ts`](assetUsedBy.test.ts).

From `web/`:

```sh
npx vitest run src/editor/shell
```

File categories keep monster blocks beside monsters and character blocks beside characters. Deep search restores cached entries without waiting for an idle callback for each game; uncached extraction still yields before reading.
