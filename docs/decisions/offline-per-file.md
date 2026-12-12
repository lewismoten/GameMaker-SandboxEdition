Time format: ISO 8601 calendar dates (YYYY-MM-DD).

# Download offline copies per file and test the production build

Adopted 2026-11-15 (`801217b19` and `4b9279687`).

**Decision.** Play offline and the desk’s `OFFLINE.EXE` save Core plus the visitor’s chosen tiers from the manifest of published files. Run `npm run check:offline -- --dist <scratch-production-build>` from `web/` to exercise the finished copy in a browser. [web/scripts/offlineManifest.ts:40](../../web/scripts/offlineManifest.ts#L40) · [web/src/offline/README.md:48](../../web/src/offline/README.md?plain=1#L48) · [web/scripts/checkOffline.ts:4](../../web/scripts/checkOffline.ts#L4)

**Why.** The old 69 MB ZIP doubled the size of the Pages site. Serving the existing files lets visitors choose how much to store and reuse verified files after an interruption or update. The previous copy stays available until every selected file passes verification and the new cache pointer is published. [web/src/offline/archiveStore.ts:128](../../web/src/offline/archiveStore.ts#L128)

Only a production build includes the service worker. With `--dist`, the check serves raw `.gz` bytes the way Pages does, so the browser hashes the same bytes as the manifest. It cuts the network, checks a Core-only cold start, then checks game playback and recorded audio with the optional tiers installed. [web/scripts/checkOffline.ts:42](../../web/scripts/checkOffline.ts#L42) · [web/scripts/checkOffline.ts:155](../../web/scripts/checkOffline.ts#L155) · [web/scripts/checkOffline.ts:223](../../web/scripts/checkOffline.ts#L223) · [web/scripts/checkOffline.ts:244](../../web/scripts/checkOffline.ts#L244)
