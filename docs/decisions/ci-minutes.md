Time format: ISO 8601 calendar dates (YYYY-MM-DD).

# Run routine checks locally to conserve Actions minutes

Local verification policy adopted 2026-11-02 (`b2defefcf`).

**Decision.** Run formatting, lint, typechecking and tests locally with `npm run verify`, and game checks with `npm run check:games`. Reserve Actions minutes for release builds, publishing and manually requested checks. [package.json:21](../../package.json#L21) · [package.json:32](../../package.json#L32) · [.github/workflows/packages.yml:4](../../.github/workflows/packages.yml#L4)

**Why.** Lewis budgets the total minutes for a run. Each job bills at least one minute, so workflows use as few jobs as possible and must work with a cold cache. The manual SDK workflow runs on request because developers already run those tests locally before a push. The tag-triggered package publisher still runs a fast package test within its five-minute job. Pages builds run on the maintainer’s Mac. [AGENTS.md:125](../../AGENTS.md?plain=1#L125) · [.github/workflows/publish-packages.yml:26](../../.github/workflows/publish-packages.yml#L26) · [.github/workflows/publish-packages.yml:91](../../.github/workflows/publish-packages.yml#L91) · [docs/package-releases.md:49](../package-releases.md?plain=1#L49)
