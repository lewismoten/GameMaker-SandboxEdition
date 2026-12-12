Time format: ISO 8601 calendar dates (YYYY-MM-DD).

# Reveal a secret game only when its own gate opens

Catalog gating introduced 2026-10-21 (`0d25eb488`). The rule for an opened gate was clarified on 2026-11-30 (`29075d1b6`).

**Decision.** When a game’s `about.json` sets `"secret": true`, nothing a player sees may name, count, link to or hint at it before that player opens its gate. Once the gate opens, the catalog may show that game and its box may appear on the desk. [AGENTS.md:205](../../AGENTS.md?plain=1#L205)

**Why.** The catalog entry is something the player earns by completing a hunt. Even a count in a download list or a box in a tour screenshot could give away the discovery. The build puts each hidden entry in its gate’s list, and the catalog fetches only lists the player has unlocked. Start test browsers and screenshot profiles with both gates closed. [web/scripts/cdGamesScan.ts:212](../../web/scripts/cdGamesScan.ts#L212) · [web/src/project/secretGames.ts:92](../../web/src/project/secretGames.ts#L92) · [AGENTS.md:211](../../AGENTS.md?plain=1#L211)
