# The Pages build downloads pinned Pocket firmware

**Decided:** 2026-11-14 (`a6b38c355`).

**What:** Pocket firmware images ship as release assets of `gamemaker-pocket`. This
repository tracks the release tag, byte size and SHA-256 hash for each image. Before building
the site, `release:pages` downloads missing images into the web flasher's git-ignored firmware
directory. A failed download or a file that fails verification stops the release.

**Why:** Publishing the binaries with the firmware release appears intended to keep successive
images out of this repository's history. The pin tells the site build exactly which bytes to
ship. The Pocket release must therefore exist before the site release that uses it.

**Where it is written down:** [Site release procedure](../package-releases.md),
[firmware pin](../../web/scripts/pocketFirmware.json) and [download and verification script](../../web/scripts/pocketFirmware.ts).
