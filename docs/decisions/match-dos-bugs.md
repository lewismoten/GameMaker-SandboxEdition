Time format: ISO 8601 calendar dates (YYYY-MM-DD).

# Match DOS behavior, bugs included

Rule recorded 2026-10-31 (`b33408537`).

**Decision.** Check the original C in `code/GM` before changing the web engine. If PLAYGAME has the same bug, preserve its behavior and document the proposed correction. [AGENTS.md:158](../../AGENTS.md?plain=1#L158)

**Why.** Existing games should play the same way on the web and in DOS. For example, when a character jumps into the edge of a ceiling block, PLAYGAME can move the character sideways into the gap. Removing that snap would change where the same jump lands. Compare the two assignments in the original collision routine with their counterparts in the port. [code/GM/PLAYGAME.C:3647](../../code/GM/PLAYGAME.C#L3647) · [web/packages/engine/src/engine/character.ts:168](../../web/packages/engine/src/engine/character.ts#L168)
