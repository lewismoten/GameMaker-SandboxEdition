Time format: ISO 8601 calendar dates (YYYY-MM-DD).

# Each branch writes its own release-note fragment

Adopted 2026-11-06 (`88972853a`).

**Decision.** For each release target a user-visible change affects, add one uniquely named `changes/unreleased/<target>/<slug>.md` file with a category heading and a single bullet. At release time, `release:cut` combines that target’s fragments with existing Unreleased entries and removes the consumed files after writing the release. [changes/README.md:3](../../changes/README.md?plain=1#L3) · [web/scripts/release/cut.ts:19](../../web/scripts/release/cut.ts#L19)

**Why.** Concurrent branches used to edit the same section of `CHANGELOG.md` and hit merge conflicts. Separate files let both notes land independently. The release tooling groups them by category in filename order, so the order branches merge needn’t determine how readers see their changes. The published changelog links to the full list in `changes/release/<target>/<version>.md`. [web/scripts/release/fragments.ts:39](../../web/scripts/release/fragments.ts#L39) · [changes/README.md:16](../../changes/README.md?plain=1#L16)
