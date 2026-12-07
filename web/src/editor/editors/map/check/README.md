# `editor/editors/map/check/`: level-check UI, heat maps and author play sessions

Part of the [source map](../../../../README.md).

Presents the level-check worker’s progress, heat and findings beside the map, along with the author’s recorded play heat.

## Main files

- [`checkPanel.ts`](checkPanel.ts): Coordinates the panel, map overlays, legends, and live/saved heat comparison views.
- [`checkRun.ts`](checkRun.ts): Owns worker run/cancel progress, run settings, heat conversion, and saved companion results.
- [`checkFindings.ts`](checkFindings.ts): Renders finding filters, acceptance controls, fixes, and their Undo.
- [`myHeat.ts`](myHeat.ts): Records touched cells/deaths from elapsed ticks, merges sparse session data, and computes combined/comparison heat and coverage.
- [`playSession.ts`](playSession.ts): Associates recorded frames with scenes sharing the selected map, extracts scene takes, and persists accumulated heat.
- [`markInfo.ts`](markInfo.ts): Converts heat steps and overlay marks into tooltip/readout text.

## Loading and development

[`map.ts`](../map.ts) dynamically loads the check panel; [`playScene.ts`](../../../widgets/playScene.ts) records play-session heat.

Results and author heat are companion data. To reverse a change to game files made by a finding's fix button, choose **Undo fix** in the panel. For a maze painted with the panel's generator, use the map editor's **Undo**. Hiding the panel clears overlays but does not cancel an active worker.

## Tests

Colocated coverage includes [`markInfo.test.ts`](markInfo.test.ts), [`myHeat.test.ts`](myHeat.test.ts), [`playSession.test.ts`](playSession.test.ts).

From `web/`:

```sh
npx vitest run src/editor/editors/map/check
```
