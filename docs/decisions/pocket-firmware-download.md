Time format: ISO 8601 calendar dates (YYYY-MM-DD).

# Build Pocket firmware in gamemaker-pocket and verify it here

Repository split on 2026-11-09 (`a10b3a7b1`). Firmware downloads pinned on 2026-11-14 (`a6b38c355`).

**Decision.** Build and release the board firmware in `gamemaker-pocket`, which owns the firmware’s C++ and host tests. GameMaker keeps the data exporters, four host-check scripts for gameplay, cards, controls and color, and the web installer. [AGENTS.md:138](../../AGENTS.md?plain=1#L138)

**Why.** The gameplay check needs both repositories. It feeds the same recorded keys to GameMaker’s engine and the compiled Pocket core, then compares the results tick by tick on the packed game data. The scripts find the clone through `GAMEMAKER_POCKET_DIR` and skip when it is absent, so ordinary GameMaker verification can run independently. [web/scripts/pocketHostCheck.ts:1](../../web/scripts/pocketHostCheck.ts#L1) · [web/scripts/pocketRepo.ts:12](../../web/scripts/pocketRepo.ts#L12)

The Pages build needs the exact firmware bytes promised by its installer. After the Pocket release exists, the site build can reuse matching images or download the pinned assets and check their size and SHA-256. This keeps successive firmware binaries out of GameMaker’s source history. [web/scripts/pocketFirmware.json:2](../../web/scripts/pocketFirmware.json#L2) · [web/scripts/pocketFirmware.ts:28](../../web/scripts/pocketFirmware.ts#L28) · [scripts/release/publish-pages.mjs:74](../../scripts/release/publish-pages.mjs#L74)
