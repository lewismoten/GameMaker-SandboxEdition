# Play offline downloads the selected files

**Decided:** 2026-11-15 (`801217b19` and `4b9279687`).

**What:** Play offline and the desk's `OFFLINE.EXE` use a manifest of individual site files.
Every copy includes Core, and the visitor chooses which optional tiers to add. An interrupted download can resume,
and an update reuses files that match the new manifest's SHA-256 hashes. The previous complete
copy stays available until every file in the replacement has been verified.

**Why:** The old 69 MB ZIP duplicated the site's files and doubled the size of the site on
`gh-pages`. Downloading the published files directly removes that second copy. Grouping them
in tiers lets visitors save just the parts they want offline.

**Where it is written down:** [Offline copy and tier rules](../../web/src/offline/README.md)
and the [manifest builder](../../web/scripts/offlineManifest.ts).
