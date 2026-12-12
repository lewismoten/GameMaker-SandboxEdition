Time format: ISO 8601 calendar dates (YYYY-MM-DD).

# Keep editor-only data in the project companion

Introduced 2026-10-23 (`3016aa12c`).

**Decision.** Store editor-only data such as map stamps and terrains in a versioned JSON companion beside the game files in the project’s IndexedDB record. DOS, native and web-page builds omit the companion. [web/src/project/storage.ts:29](../../web/src/project/storage.ts#L29) · [AGENTS.md:161–162](../../AGENTS.md?plain=1#L161-L162)

**Why.** An author needs those editing tools again after restoring a backup, while the original DOS tools still need to read the game files. The “Game files (.zip)” backup adds a nonempty companion as `<game>.GMX`. Import reads its contents back into the project and removes the file from the game’s file list. [web/src/project/companion.ts:150](../../web/src/project/companion.ts#L150) · [web/src/project/companion.ts:135](../../web/src/project/companion.ts#L135)
