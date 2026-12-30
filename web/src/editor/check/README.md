# `editor/check/`: level check orchestration, worker protocol, exploration and reporting

Part of the [source map](../../README.md).

Runs level checks against native game data and engine-backed exploration, returning findings and route/heat data for editor and assistant callers.

## Main files

- [`client.ts`](client.ts): `startCheck` launches the module worker, forwards progress/live messages, resolves the report, and rejects cancellation with `AbortError`.
- [`worker.ts`](worker.ts): Reconstructs `GameFiles`, calls `runChecks`, and posts progress, live data, completion, or errors.
- The portable animation check is `fliCheck` from `@lewismoten/gamemaker-sandbox-tools/fli-check`, shared with the kit runner through `report.ts`.
- [`report.ts`](report.ts): Collects scene/game checks, optional exploration and comparison runs, then deduplicates and sorts findings into serializable summaries.
- [`sim.ts`](sim.ts): `SceneSim` loads and ticks engine worlds with synthetic keys, seeded randomness, and compact snapshot/restore support.
- [`terrainStates.ts`](terrainStates.ts): Follows touch and animation cycles to identify possible passages and footings for planning.
- [`platformGoals.ts`](platformGoals.ts): Ranks platform routes between footings with relaxed jump arcs, including map wrapping, so falling past an exit does not replace a stair route. Actual moves and replay determine reachability.
- [`goalDistances.ts`](goalDistances.ts): Ranks goals by wrapped distance around permanent walls, allowing blocks that can open through touch or animation. It guides search without claiming that a jump or gate is reachable.
- [`gateDistances.ts`](gateDistances.ts): Builds on `goalDistances.ts` for the hero's counters: a counter-gated wall stays shut until the counter can pay for it, so a cell behind it ranks by the way through a key (a block that raises the counter) instead of through the locked door.
- [`explore.ts`](explore.ts): Searches bucketed scene states using generated moves, recording heat, exits, incidents, and graph edges; retains the public exploration exports. Its types live in [`exploreTypes.ts`](exploreTypes.ts), timed terrain, priority heap and carried-supply helpers in [`exploreSearch.ts`](exploreSearch.ts), and stuck-area confirmation and touch-source lookup in [`exploreFindings.ts`](exploreFindings.ts).
- [`verifyExits.ts`](verifyExits.ts): Replays each exit a scene's exploration found with every monster moving. The playtest carries the replay's tick, hit points and state into its result. If a route misses its link, the exact search can use the time left and gets at least five seconds (or the scene budget if shorter), shared across missing links. If time runs out with a link still unconfirmed, the check reports incomplete coverage.
- [`stuckGraph.ts`](stuckGraph.ts) finds trap candidates and orders their strongly connected components so downstream escapes are tested first. [`stuck.ts`](stuck.ts) groups confirmed places for the report.

## Loading and development

[`checkPanel.ts`](../editors/map/check/checkPanel.ts) calls startCheck to run the worker; [`editorContext.ts`](../../assistant/bridge/editorContext.ts) loads the client dynamically for assistant context.

Findings are suggestions, not proof of playability. Disabling exploration does not disable every engine-backed probe. Accepted finding keys are stored in companion data; acceptance changes presentation, not the check report.

Slower hands tries single-key routes first. If those fail where the ordinary bot got through, it also tries held steering, pressing and releasing one key per pause. This distinguishes a slower cadence from a one-key-only preference. Exploration keeps intermediate touch-block changes, such as a cracked crate that needs another hit, even when their solidity is unchanged.

## Subareas

[`checks/`](checks/README.md), [`generators/`](generators/README.md), [`walk/`](walk/README.md).

## Tests

`checkClass.ts` classes every check as hard (a proven failure that can be fixed but not dismissed), judged or taste, with a reason.

Colocated coverage includes [`checkClass.test.ts`](checkClass.test.ts), [`accepted.test.ts`](accepted.test.ts), [`checks.test.ts`](checks.test.ts), [`course.test.ts`](course.test.ts).

From `web/`:

```sh
npx vitest run src/editor/check
```

The built-disk slower-hands regressions are local checks because scene exploration exceeds 50 ms. Build `take-the-wheel`, `drop-down`, and `stick-man-stars`, then run `npm run check:steady` from `web/`.
