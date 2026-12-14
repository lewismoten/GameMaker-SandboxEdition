# `assistant/tools/`: the tool set, defined once

Part of [`assistant/`](../README.md) and the [source map](../../README.md). Every tool an AI can use on a game: a name, a short description, a flat JSON Schema (no `$ref` or unions, so it converts to OpenAI-style function calling and to MCP) and a handler that works on a `GameContext` with no DOM.

Entry points: `index.ts` lists the tools in the order a model sees them. The chat (`chat/chatTools.ts`), the bridge (`bridge/`), WebMCP (`../webmcp.ts`) and the MCP server (`web/scripts/mcp/`) all run them through `run.ts`.

- `types.ts`: the tool and `GameContext` types.
- `run.ts`: checks arguments, refuses writes while read-only, and gives every write its `dry_run`.
- `common.ts`: what the tools share (reading the game and its files, with clear errors).
- `gameTools.ts`: summary, files, scenes and links. `mapTools.ts`: a level's map. `blockTools.ts`: block sets. `actorTools.ts`: monsters and the hero. `screenTools.ts`: palettes, text, slide lists. `playerTools.ts`: DOS player patches.
- `checkTools.ts`: validate, the Level check and the walkthrough bot. `renderTools.ts`: PNG pictures.
- `recipeTools.ts` looks up recipes for [level types](recipes/kinds.ts) and [individual mechanics](recipes/parts.ts).
- `memoryContext.ts`: a `GameContext` over files in memory, for the MCP server and tests.

Handlers run in Node and in a worker, so keep them independent of the DOM. Define each tool once.

[`tools.test.ts`](tools.test.ts) exercises the shared handlers, [`paletteFor.test.ts`](paletteFor.test.ts) checks scene palette selection, and [`recipeTools.test.ts`](recipeTools.test.ts) checks the tool names and arguments used in recipe steps.

Check: `cd web && npx vitest run src/assistant`.
