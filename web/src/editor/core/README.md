# `editor/core/`: shared editor project, history, DOM and indexed drawing helpers

Part of the [source map](../../README.md).

Shares project state, history, DOM controls and indexed drawing across the editors and other browser UI.

## Main files

- [`project.ts`](project.ts): Owns open-game files, parsed-game caching, companion extras, change listeners, autosave, palette selection, and filename helpers.
- [`uses.ts`](uses.ts) finds where a file, block or palette color is used. Used by attributes repeated references to their immediate container.
- [`sceneReferences.ts`](sceneReferences.ts) follows scene slots through slide shows and backdrops for Quick open and Overview. It resolves CD filename aliases, stops cycles and follows the player's 64-file path limit. Each containing slot counts once. A single render shares expansions across scenes and GAMs in the same directory.
- [`windowUndoKeys.ts`](windowUndoKeys.ts) handles editor undo and redo shortcuts. Editors that handle keys inside their own panel can register a separate listener for shortcuts elsewhere on the page.
- [`history.ts`](history.ts): Provides bounded generic snapshot undo/redo.
- [`fileUndo.ts`](fileUndo.ts): Provides whole-file history with merging/joining/splitting; `fileUndo` adds buttons and removable keyboard handling.
- [`ui.ts`](ui.ts): Provides DOM construction, dialogs, fields, notices, downloads, file picking, and debounce helpers. Notices default to the top modal when one is open. Pass `{ page: true }` to keep a notice on the page after the dialog closes. Identical notices coalesce for one second; pass `{ repeat: true }` for a new deliberate attempt or final outcome. `{ persistent: true }` notices have independent caller-owned lifetimes and never coalesce. Only the newest three passing notices stay (one on a phone), but the newest error is never pushed out early by a later one (`crowdedOut`).
- [`progressAnnouncements.ts`](progressAnnouncements.ts): Samples intermediate speech at five-second intervals while visible progress updates freely; terminal outcomes bypass the interval and disable further progress. Create one per operation; it owns no timers.
- [`draw.ts`](draw.ts): Provides cached palette lookup tables and indexed/block canvas rendering.

## Loading and development

[`modernUi.ts`](../../modernUi.ts) constructs Project for the workspace.

Companion extras stay separate from native game files. Whole-file Undo retains byte-array references, so edits must replace arrays rather than mutate saved bytes. Read-only projects restrict persistence and extra-data changes.

## Tests

Colocated coverage includes [`gameControls.test.ts`](gameControls.test.ts), [`readOnly.test.ts`](readOnly.test.ts), [`readablePalette.test.ts`](readablePalette.test.ts).

From `web/`:

```sh
npx vitest run src/editor/core
```

`libraryCatalog.ts` separates CD, Sandbox & Bizarre, and Starter assets and excludes secret entries. The file picker can filter each source by game before choosing an asset. The picker retains per-game palette copies so deduplication cannot remove a game from that filter.
