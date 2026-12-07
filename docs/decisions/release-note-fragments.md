# Each branch writes its own release-note fragment

**Decided:** 2026-11-06 (`88972853a`).

**What:** A branch that changes something a user or package consumer sees writes one note in
`changes/unreleased/<target>/<slug>.md` for each affected target. At release time, `release:cut`
collects those notes and any existing Unreleased entries. The changelog keeps a summary and
highlights, with a link to the full list in `changes/release/<target>/<version>.md` (2026-11-07,
`7a9507860` and `3b2d42e4a`).

**Why:** Concurrent branches used to edit the same section of the changelog and conflict at
merge time. Giving each note its own filename lets both branches' entries reach the release.

**Where it is written down:** [Release-note fragments](../../changes/README.md) and the
release-notes rule in [AGENTS.md](../../AGENTS.md).
